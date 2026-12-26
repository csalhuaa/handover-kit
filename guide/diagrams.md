---
description: Diagrams in documents: Mermaid (.mmd) and draw.io (.drawio) sources, handover diagrams, the mxGraph skeleton and icon libraries
---

# Diagrams

How users work with the system (who does what, which screens) is not Mermaid: use visual flows (`handover guide user-flows`).

Prefer `flowchart LR` and aim for 5 to 6 nodes per diagram, never more than 8 (more is unreadable on portrait A4); a tall `flowchart TD` takes a full page. Split bigger flows into several diagrams. `handover lint` warns (`diagram-too-dense`) when a flowchart has more than 8 nodes or an ER diagram more than 6 entities.

For the deployment manual: a deployment diagram (hosts, containers, ports, networks, external services) belongs in draw.io; the release and rollback procedure, the startup order and the backup flow belong in Mermaid.

A diagram source lives next to the document (`documents/<type>/diagramas/<name>.mmd` or `.drawio`) and is referenced like an image: `![Deployment architecture](diagramas/arquitectura.drawio)`. `handover build` renders it to `<name>.<ext>.png` plus a `.png.json` sidecar with the hash of the source; a PNG whose hash matches is reused, so people without the tools can still build. Always run `handover diagrams` after writing or changing one, look at the PNG, and **commit the PNG and the `.png.json`** together with the source.

- **Mermaid (`.mmd`)** for flows, sequences, states and entity-relationship diagrams. Text only, renders anywhere the kit runs (Playwright Chromium). Aim for 5 to 6 nodes per diagram, never more than 8; split bigger ones. Start with `flowchart LR` or `flowchart TD`, `sequenceDiagram`, `stateDiagram-v2` or `erDiagram`. Quote labels that contain parentheses or punctuation (`A["Cola (Redis)"]`). Do not set colors or fonts: the theme comes from the brand.
- **draw.io (`.drawio`)** for architecture and deployment diagrams that need cloud icons or free layout. Rendering needs draw.io desktop on the machine (`handover doctor` tells); without it the build uses the committed PNG and `check` flags it when stale.

A `.drawio` file is mxGraph XML. Minimal valid skeleton (ids `0` and `1` are mandatory; every shape has `vertex="1"`, every arrow `edge="1"` with `source` and `target`):

```xml
<mxfile host="app.diagrams.net">
  <diagram id="arq" name="Arquitectura">
    <mxGraphModel dx="1000" dy="600" grid="1" gridSize="10" page="1" pageWidth="850" pageHeight="1100">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="web" value="Web app" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#EAF0F7;strokeColor=#1F3A5F;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="140" height="70" as="geometry"/>
        </mxCell>
        <mxCell id="db" value="PostgreSQL" style="shape=cylinder3;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;" vertex="1" parent="1">
          <mxGeometry x="280" y="30" width="90" height="90" as="geometry"/>
        </mxCell>
        <mxCell id="e1" value="SQL" style="edgeStyle=orthogonalEdgeStyle;html=1;endArrow=block;" edge="1" parent="1" source="web" target="db">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

Use draw.io's own shape libraries for icons: `shape=mxgraph.aws4.*` (AWS), `shape=mxgraph.azure.*` / `mxgraph.azure2.*` (Azure), `mxgraph.gcp2.*` (Google Cloud), plus the basic shapes (`rounded=1`, `shape=cylinder3` for databases, `shape=umlActor`). Use one palette (the brand color for the system's own components, one neutral and one accent for external ones), `fontSize=14` or more, left-to-right flow, labels on every arrow, no overlapping lines. If unsure of an icon's exact shape name, use a labeled rounded box instead of inventing a name.
