import type { Config, Data, Layout, LayoutAxis } from "plotly.js-basic-dist-min";
import type { Assessment, DoseRow } from "../logic/assessment.ts";
import { cssPercentile, type CfrPoint } from "../logic/simulation.ts";
import { formatNumber, formatPercent, formatShort, ordinal } from "./format.ts";

export interface Figure {
  data: Data[];
  layout: Partial<Layout>;
}

// Plotly is large: load it with the first chart instead of blocking the page.
const plotly = () => import("plotly.js-basic-dist-min").then((module) => module.default);

const INK = "#132238";
const GRID = "rgba(19, 34, 56, 0.09)";
const TOXICITY = "#960b0b";
/** -2 to +2 dose steps */
const MEDIAN = "#0b5f56";
const DOSE_COLORS = ["#1f8269", "#20846b", "#2db391", "#32c5a0", "#2fe3b6"] as const;

const CONFIG: Partial<Config> = {
  displaylogo: false,
  modeBarButtonsToRemove: ["lasso2d", "select2d", "zoomIn2d", "zoomOut2d", "autoScale2d", "toggleSpikelines"],
};

const axis = (title: string, extra: Partial<LayoutAxis>): Partial<LayoutAxis> => ({
  title: { text: title }, automargin: true, gridcolor: GRID, linecolor: "rgba(19, 34, 56, 0.3)", showline: true, mirror: true,
  zeroline: false, ...extra,
});

/** Charts follow the text size of the page, which grows on large screens. */
export const textScale = (): number => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;

const layout = (extra: Partial<Layout>): Partial<Layout> => ({
  hovermode: "closest",
  font: { family: "Outfit, sans-serif", size: 14 * textScale(), color: INK },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "#ffffff",
  margin: { l: 60, r: 16, t: 12, b: 44 },
  modebar: { bgcolor: "rgba(255, 255, 255, 0.85)", color: "#8a97a8", activecolor: INK },
  legend: { orientation: "h", x: 0.5, xanchor: "center", yref: "container", y: 0, yanchor: "bottom", font: { size: 12 * textScale() } },
  ...extra,
});

const dashedLine = (y: number, color: string) => ({
  type: "line" as const, xref: "paper" as const, x0: 0, x1: 1, y0: y, y1: y,
  line: { color, width: 1.5, dash: "dash" as const },
});

/** Name of a target line, above its left end where the curves are far away. */
const targetLabel = (y: number, text: string) => ({
  xref: "paper" as const, x: 0.01, xanchor: "left" as const, y, yanchor: "bottom" as const, text, showarrow: false,
  font: { size: 12 * textScale(), color: INK },
});

export interface ExposureChart {
  assessment: Assessment;
  /** Proportion of patients below the plotted curve */
  percentile: number;
  ecoff: number | null;
  /** mg/L, on the same scale as the results */
  additionalConcentration: number | null;
  /** Size of the chart in pixels, to label only as many values as fit */
  width: number;
  height: number;
}

/** Css/MIC against MIC. Both axes are plotted as log2 values on linear axes. */
export function exposureFigure(view: "interval" | "doses", input: ExposureChart): Figure {
  const { assessment, percentile } = input;
  const { mics, exposure, selected } = assessment;
  const ratioName = assessment.isFree ? "free Css/MIC" : "Css/MIC";
  const x = mics.map(Math.log2);
  const ratios = (concentration: number) => mics.map((mic) => concentration / mic);
  const css = (doseG: number) => cssPercentile(doseG * 1000, exposure, percentile);
  const percentileName = `${ordinal(Number((percentile * 100).toPrecision(6)))} percentile`;
  const data: Data[] = [];
  const plotted: number[] = [];

  const line = (name: string, concentration: number, style: object) => {
    const values = ratios(concentration);
    plotted.push(...values);
    data.push({
      type: "scatter", mode: "lines", name, x, y: values.map(Math.log2),
      text: values.map((value, i) => `${name}<br>MIC: ${formatNumber(mics[i]!)} mg/L<br>${ratioName}: ${formatShort(value)}`),
      hoverinfo: "text", line: { width: 2.5, ...style },
    });
  };

  if (view === "doses") {
    for (const { dose, step } of assessment.doses) {
      line(`${formatNumber(dose)} g/day${step === 0 ? " (selected)" : ""}`, css(dose),
        { color: DOSE_COLORS[step + 2], width: step === 0 ? 4 : 2 });
    }
  } else {
    const low = ratios(selected.low);
    const high = ratios(selected.high);
    plotted.push(...low, ...high);
    data.push(
      { type: "scatter", mode: "lines", x, y: low.map(Math.log2), line: { width: 0 }, hoverinfo: "skip", showlegend: false },
      {
        type: "scatter", mode: "lines", name: "95% of patients", x, y: high.map(Math.log2),
        fill: "tonexty", fillcolor: "rgba(22, 145, 130, 0.16)", line: { width: 0 },
        text: high.map((value, i) =>
          `95% of patients<br>MIC: ${formatNumber(mics[i]!)} mg/L<br>${ratioName}: ${formatShort(low[i]!)} to ${formatShort(value)}`),
        hoverinfo: "text",
      },
    );
    line("Median patient", selected.median, { color: MEDIAN, width: 3 });
    line(percentileName, css(selected.dose), { color: "#1f9d6b", dash: "dash" });
  }

  if (input.additionalConcentration !== null) {
    line(`${formatNumber(input.additionalConcentration)} mg/L`, input.additionalConcentration, { color: "#b86614", dash: "dot" });
  }

  let xLow = x[0]!;
  let xHigh = x.at(-1)!;
  const threshold = assessment.toxicityThreshold;
  if (threshold !== null) {
    plotted.push(threshold);
    xLow = Math.min(xLow, 0);
    xHigh = Math.max(xHigh, 0);
    data.push({
      type: "scatter", mode: "markers", name: input.width < 500 ? "Toxicity" : "Toxicity threshold (at MIC = 1)", x: [0], y: [Math.log2(threshold)],
      marker: { color: TOXICITY, size: 11 }, hoverinfo: "text",
      text: [`Toxicity threshold<br>${formatShort(threshold)} mg/L, drawn at MIC = 1`],
    });
  }

  const labelEvery = Math.max(1, Math.ceil((mics.length * 42 * textScale()) / Math.max(input.width - 90, 100)));
  const labelled = mics.filter((_, i) => (i - Math.max(mics.indexOf(1), 0)) % labelEvery === 0);

  const yLow = Math.log2(Math.min(...plotted));
  const yHigh = Math.log2(Math.max(...plotted));
  const tickSpace = Math.max(input.height - 110 * textScale(), 60) / (yHigh - yLow);
  const tickStep = [1, 2, 4].find((candidate) => candidate * tickSpace >= 22 * textScale()) ?? 8;
  const yTicks: number[] = [];
  for (let tick = Math.ceil(yLow / tickStep) * tickStep; tick <= yHigh; tick += tickStep) yTicks.push(tick);

  if (input.ecoff !== null) {
    const at = Math.log2(input.ecoff);
    data.push({
      type: "scatter", mode: "lines", name: input.width < 500 ? "ECOFF" : `ECOFF (${formatNumber(input.ecoff)} mg/L)`, x: [at, at], y: [yLow, yHigh],
      line: { color: "#55637a", width: 1.5, dash: "dash" }, hoverinfo: "name",
    });
  }

  return {
    data,
    layout: layout({
      shapes: [dashedLine(0, "#2b94ab"), dashedLine(2, "#0e877b")],
      annotations: [targetLabel(0, "Css = MIC"), targetLabel(2, "Css = 4 × MIC")],
      xaxis: axis("MIC (mg/L)", {
        range: [xLow - 0.15, xHigh + 0.15], tickmode: "array", tickangle: 0,
        tickvals: labelled.map(Math.log2), ticktext: labelled.map((mic) => formatNumber(mic)),
      }),
      yaxis: axis(assessment.isFree ? "Free Css/MIC" : "Css/MIC", {
        range: [yLow - 0.2, yHigh + 0.2], tickmode: "array", tickvals: yTicks,
        ticktext: yTicks.map((tick) => formatNumber(2 ** tick, tick < 0 ? 3 : 12)),
      }),
    }),
  };
}

/** Same x scale as the R version (pseudo-log), which keeps 0 g on the axis. */
const pseudoLog = (value: number): number => Math.asinh(value / 2);

export function cfrFigure(points: CfrPoint[], selected: DoseRow): Figure {
  const x = points.map((point) => pseudoLog(point.doseG));
  const maxDose = Math.max(points.at(-1)!.doseG, selected.dose);
  const ticks = [0, 1, 2, 3, 5, 10, 20, 30, 40].filter((dose) => dose <= maxDose);
  const series = (name: string, hoverName: string, color: string, values: number[]): Data => ({
    type: "scatter", mode: "lines", name, x, y: values, line: { color, width: 2.5 }, hoverinfo: "text",
    text: values.map((value, i) =>
      `Daily dose: ${formatNumber(points[i]!.doseG)} g/day<br>${hoverName}: ${formatPercent(value)}`),
  });
  const data = [series("CFR", "Cumulative fraction of response", DOSE_COLORS[2], points.map((point) => point.cfr))];
  const toxicity = points.map((point) => point.toxicity).filter((value) => value !== null);
  if (toxicity.length) data.push(series("Toxicity risk", "Toxicity risk", TOXICITY, toxicity));
  const markers: [number | null, string, string][] = [
    [selected.cfr, "CFR", DOSE_COLORS[2]], [selected.toxicity, "Toxicity risk", TOXICITY],
  ];
  for (const [value, name, color] of markers) {
    if (value === null) continue;
    data.push({
      type: "scatter", mode: "markers", x: [pseudoLog(selected.dose)], y: [value], showlegend: false, hoverinfo: "text",
      text: [`Selected dose: ${formatNumber(selected.dose)} g/day<br>${name}: ${formatPercent(value)}`],
      marker: { color, size: 11, line: { color: "#ffffff", width: 2 } },
    });
  }

  return {
    data,
    layout: layout({
      showlegend: true,
      shapes: [dashedLine(0.1, "#2b94ab"), dashedLine(0.9, "#0e877b")],
      xaxis: axis("Daily dose (g/day)", { tickmode: "array", tickvals: ticks.map(pseudoLog), ticktext: ticks.map(String) }),
      yaxis: axis("Proportion of patients", { range: [-0.03, 1.03], tickformat: ".0%" }),
    }),
  };
}

export async function draw(target: HTMLElement, figure: Figure): Promise<void> {
  const Plotly = await plotly();
  const { clientWidth: width, clientHeight: height } = target;
  if (width > 150 && height > 120) await Plotly.react(target, figure.data, { ...figure.layout, width, height }, CONFIG);
}
