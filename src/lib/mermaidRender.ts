/**
 * Renders a Mermaid diagram to SVG using native SVG <text> labels (htmlLabels: false),
 * linear connectors, and high-contrast base theme variables so node/diamond/edge labels
 * never clip or wrap awkwardly.
 */
export async function renderMermaidSvg(
  renderId: string,
  source: string
): Promise<string> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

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
    themeVariables: {
      fontFamily: "Inter, system-ui, sans-serif",
      fontSize: "13px",
      primaryColor: "#232825",
      primaryTextColor: "#f3f4f6",
      primaryBorderColor: "#52525b",
      lineColor: "#9ca3af",
      edgeLabelBackground: "#18181b",
      clusterBkg: "#1c1f1d",
      clusterBorder: "#3f3f46",
      textColor: "#f3f4f6",
      secondaryColor: "#27272a",
      tertiaryColor: "#1f2421",
    },
  });

  const { svg } = await mermaid.render(renderId, source);
  return svg;
}
