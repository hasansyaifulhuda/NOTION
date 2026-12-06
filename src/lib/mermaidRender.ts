import { sanitizeSvgMarkup } from "@/lib/sanitize";

/**
 * Renders a Mermaid diagram to SVG using native SVG <text> labels (htmlLabels: false),
 * linear connectors, and theme-aware high-contrast variables so node/diamond/edge labels
 * remain sharp in both dark mode and light mode without clipping.
 */
export async function renderMermaidSvg(
  renderId: string,
  source: string,
  mode: "auto" | "dark" | "light" = "dark"
): Promise<string> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const resolvedDark =
    mode === "dark"
      ? true
      : mode === "light"
        ? false
        : typeof document === "undefined"
          ? true
          : document.documentElement.getAttribute("data-theme") !== "light";

  const { default: mermaid } = await import("mermaid");
  mermaid.initialize({
    startOnLoad: false,
    theme: "base",
    securityLevel: "strict",
    fontFamily: "Inter, system-ui, sans-serif",
    flowchart: {
      htmlLabels: false,
      curve: "linear",
      nodeSpacing: 40,
      rankSpacing: 45,
      padding: 14,
      useMaxWidth: false,
    },
    themeVariables: resolvedDark
      ? {
          fontFamily: "Inter, system-ui, sans-serif",
          fontSize: "13px",
          primaryColor: "#232825",
          primaryTextColor: "#f8fafc",
          primaryBorderColor: "#6fb396",
          lineColor: "#cbd5e1",
          edgeLabelBackground: "#18181b",
          clusterBkg: "#1c1f1d",
          clusterBorder: "#52525b",
          textColor: "#f8fafc",
          secondaryColor: "#27272a",
          tertiaryColor: "#1f2421",
        }
      : {
          fontFamily: "Inter, system-ui, sans-serif",
          fontSize: "13px",
          primaryColor: "#f2efe9",
          primaryTextColor: "#1f1e1b",
          primaryBorderColor: "#2f5d4a",
          lineColor: "#57534a",
          edgeLabelBackground: "#faf8f4",
          clusterBkg: "#f7f5f0",
          clusterBorder: "#bdb6a8",
          textColor: "#1f1e1b",
          secondaryColor: "#e7e2d8",
          tertiaryColor: "#ffffff",
        },
  });

  // Strip directive blocks attempting to override securityLevel or inject themeCSS.
  const safeSource = source.replace(/%%\{[\s\S]*?\}%%/g, "");
  const { svg } = await mermaid.render(renderId, safeSource);
  return sanitizeSvgMarkup(svg);
}
