import type { Config, Data, Layout, LayoutAxis, PlotlyHTMLElement } from "plotly.js-basic-dist-min";
import { cssPercentile, type CfrPoint, type Exposure } from "../logic/simulation.ts";
import { formatNumber } from "./format.ts";

// Plotly is large: load it with the first chart instead of blocking the page.
const plotly = () => import("plotly.js-basic-dist-min").then((module) => module.default);

const INK = "#132238";
const GRID = "rgba(19, 34, 56, 0.09)";
const TOXICITY = "#960b0b";
/** -2 to +2 dose steps, light to dark reversed as in the dose badges. */
export const DOSE_COLORS = ["#1f8269", "#20846b", "#2db391", "#32c5a0", "#2fe3b6"] as const;

const CONFIG: Partial<Config> = {
  displaylogo: false,
  responsive: true,
  modeBarButtonsToRemove: ["lasso2d", "select2d", "zoomIn2d", "zoomOut2d", "autoScale2d", "toggleSpikelines"],
};

const axis = (title: string, extra: Partial<LayoutAxis>): Partial<LayoutAxis> => ({
  title: { text: title }, gridcolor: GRID, linecolor: "rgba(19, 34, 56, 0.3)", showline: true, mirror: true,
  zeroline: false, ...extra,
});

const layout = (extra: Partial<Layout>): Partial<Layout> => ({
  hovermode: "closest",
  font: { family: "Outfit, sans-serif", size: 14, color: INK },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "#ffffff",
  margin: { l: 70, r: 20, t: 30, b: 60 },
  legend: { orientation: "h", x: 0, y: -0.2, yanchor: "top", font: { size: 12 } },
  ...extra,
});

const dashedLine = (y: number, color: string) => ({
  type: "line" as const, xref: "paper" as const, x0: 0, x1: 1, y0: y, y1: y,
  line: { color, width: 1.5, dash: "dash" as const },
});

export interface PtaInput {
  /** g/day */
  dose: number;
  /** g/day */
  doseIncrement: number;
  exposure: Exposure;
  freeFraction: boolean;
  /** Proportion of patients below the plotted curve */
  percentile: number;
  mics: number[];
  ecoff: number | null;
  /** mg/L, total concentrations */
  toxicityThreshold: number | null;
  additionalConcentration: number | null;
}

export function doseSteps(dose: number, increment: number): number[] {
  return [-2, -1, 0, 1, 2].map((step) => Number((dose + step * increment).toPrecision(12)));
}

const stepLabel = (step: number, dose: number): string => {
  const regimen = `(${formatNumber(dose)} g/day)`;
  if (step === 0) return `Selected regimen ${regimen}`;
  const count = Math.abs(step);
  return `${count} dose step${count > 1 ? "s" : ""} ${step < 0 ? "below" : "above"} selected regimen ${regimen}`;
};

/** Css/MIC against MIC. Both axes are plotted as log2 values on linear axes. */
export function ptaFigure(view: "doses" | "interval", input: PtaInput): { data: Data[]; layout: Partial<Layout> } {
  const { exposure, mics, percentile } = input;
  const ratioName = input.freeFraction ? "free Css/MIC" : "Css/MIC";
  const x = mics.map(Math.log2);
  const css = (doseG: number, p: number) => cssPercentile(doseG * 1000, exposure, p);
  const ratios = (concentration: number) => mics.map((mic) => concentration / mic);
  const data: Data[] = [];
  const plottedRatios: number[] = [];

  const line = (name: string, concentration: number, style: object, hoverName = name) => {
    const values = ratios(concentration);
    plottedRatios.push(...values);
    data.push({
      type: "scatter", mode: "lines", name, x, y: values.map(Math.log2),
      text: values.map((value, i) =>
        `MIC: ${formatNumber(mics[i]!)} mg/L<br>${hoverName}<br>${ratioName} ratio: ${formatNumber(value, 4)}`),
      hoverinfo: "text", line: { width: 2.5, ...style },
    });
  };

  const doses = doseSteps(input.dose, input.doseIncrement);
  // Same vertical scale in both views, so that they can be compared.
  const scaleValues = [
    ...doses.filter((dose) => dose > 0).flatMap((dose) => ratios(css(dose, percentile))),
    ...ratios(css(input.dose, 0.025)), ...ratios(css(input.dose, 0.975)),
  ];

  if (view === "doses") {
    doses.forEach((dose, index) => {
      if (dose <= 0) return;
      line(`${formatNumber(dose)} g/day${index === 2 ? " (selected)" : ""}`, css(dose, percentile),
        { color: DOSE_COLORS[index], width: index === 2 ? 4 : 2 }, stepLabel(index - 2, dose));
    });
  } else {
    const low = ratios(css(input.dose, 0.025));
    const high = ratios(css(input.dose, 0.975));
    data.push(
      { type: "scatter", mode: "lines", x, y: low.map(Math.log2), line: { width: 0 }, hoverinfo: "skip", showlegend: false },
      {
        type: "scatter", mode: "lines", name: "95% probability interval", x, y: high.map(Math.log2),
        fill: "tonexty", fillcolor: "rgba(8, 137, 241, 0.12)", line: { width: 0 },
        text: high.map((value, i) =>
          `MIC: ${formatNumber(mics[i]!)} mg/L<br>95% interval: ${formatNumber(low[i]!, 4)} to ${formatNumber(value, 4)} ${ratioName}`),
        hoverinfo: "text",
      },
    );
    line("Median (50th percentile)", css(input.dose, 0.5), { color: "#1d4f91", dash: "dash" });
    line(`Selected percentile (${formatNumber(percentile * 100)}%)`, css(input.dose, percentile), { color: DOSE_COLORS[2] },
      stepLabel(0, input.dose));
  }

  if (input.additionalConcentration !== null) {
    line(`${formatNumber(input.additionalConcentration)} mg/L`, input.additionalConcentration * exposure.multiplier,
      { color: "#f2a65a", dash: "dot" }, "Additional concentration threshold");
  }

  let xLow = x[0]!;
  let xHigh = x.at(-1)!;
  if (input.toxicityThreshold !== null) {
    const threshold = input.toxicityThreshold * exposure.multiplier;
    plottedRatios.push(threshold);
    xLow = Math.min(xLow, 0);
    xHigh = Math.max(xHigh, 0);
    data.push({
      type: "scatter", mode: "markers", name: "Toxicity threshold (read at MIC = 1)", x: [0], y: [Math.log2(threshold)],
      marker: { color: TOXICITY, size: 11 }, hoverinfo: "text",
      text: [`Reference MIC: 1 mg/L<br>Toxicity threshold<br>Threshold concentration: ${formatNumber(threshold)} mg/L`],
    });
  }

  const allRatios = [...plottedRatios, ...scaleValues];
  const yLow = Math.log2(Math.min(...allRatios));
  const yHigh = Math.log2(Math.max(...allRatios));
  const yTicks: number[] = [];
  // Every second power of two once the axis gets crowded.
  const tickStep = yHigh - yLow > 14 ? 2 : 1;
  for (let tick = Math.ceil(yLow / tickStep) * tickStep; tick <= yHigh; tick += tickStep) yTicks.push(tick);

  if (input.ecoff !== null) {
    const at = Math.log2(input.ecoff);
    data.push({
      type: "scatter", mode: "lines", name: `ECOFF (${formatNumber(input.ecoff)} mg/L)`, x: [at, at], y: [yLow, yHigh],
      line: { color: "#000000", width: 2 }, hoverinfo: "name",
    });
  }

  return {
    data,
    layout: layout({
      shapes: [dashedLine(0, "#2b94ab"), dashedLine(2, "#0e877b")],
      xaxis: axis("Minimum inhibitory concentration (MIC, mg/L)", {
        range: [xLow - 0.15, xHigh + 0.15], tickmode: "array", tickvals: x, ticktext: mics.map((mic) => formatNumber(mic)),
      }),
      yaxis: axis(input.freeFraction ? "Free Css/MIC ratio" : "Css/MIC ratio", {
        range: [yLow - 0.2, yHigh + 0.2], tickmode: "array", tickvals: yTicks,
        ticktext: yTicks.map((tick) => formatNumber(2 ** tick, 4)),
      }),
    }),
  };
}

/** Same x scale as the R version (pseudo-log), which keeps 0 g on the axis. */
const pseudoLog = (value: number): number => Math.asinh(value / 2);

export function cfrFigure(points: CfrPoint[]): { data: Data[]; layout: Partial<Layout> } {
  const x = points.map((point) => pseudoLog(point.doseG));
  const maxDose = points.at(-1)!.doseG;
  const ticks = [0, 1, 2, 3, 5, 10, 20, 30, 40].filter((dose) => dose <= maxDose);
  const series = (name: string, hoverName: string, color: string, values: number[]): Data => ({
    type: "scatter", mode: "lines", name, x, y: values, line: { color, width: 2.5 }, hoverinfo: "text",
    text: values.map((value, i) =>
      `Daily dose: ${formatNumber(points[i]!.doseG)} g/day<br>${hoverName}: ${(value * 100).toFixed(1)}%`),
  });
  const data = [series("CFR", "Cumulative fraction of response", DOSE_COLORS[2], points.map((point) => point.cfr))];
  const toxicity = points.map((point) => point.toxicity).filter((value) => value !== null);
  if (toxicity.length) data.push(series("Toxicity risk", "Toxicity risk", TOXICITY, toxicity));

  return {
    data,
    layout: layout({
      showlegend: true,
      shapes: [dashedLine(0.1, "#2b94ab"), dashedLine(0.9, "#0e877b")],
      xaxis: axis("Daily dose (g/day)", { tickmode: "array", tickvals: ticks.map(pseudoLog), ticktext: ticks.map(String) }),
      yaxis: axis("Cumulative fraction of response", { range: [-0.03, 1.03], tickformat: ".0%" }),
    }),
  };
}

export async function draw(target: HTMLElement, figure: { data: Data[]; layout: Partial<Layout> }): Promise<void> {
  const Plotly = await plotly();
  await Plotly.react(target, figure.data, figure.layout, CONFIG);
}

/** Charts drawn in a hidden tab have no size: fit them when the tab is shown. */
export async function fit(target: HTMLElement): Promise<void> {
  if ((target as PlotlyHTMLElement).data) (await plotly()).Plots.resize(target);
}

export async function clear(target: HTMLElement): Promise<void> {
  if ((target as PlotlyHTMLElement).data) (await plotly()).purge(target);
}
