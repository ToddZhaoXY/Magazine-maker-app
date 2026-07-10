# Magazine Maker Skill

Magazine Maker is a Copilot/AI skill for generating Bing-style Magazine Answer prototypes from JSON or JSONL search-result data.

It is self-contained:

- `SKILL.md` contains the workflow and generation rules.
- `templates/variant-shell.html` is the default interactive shell.
- `templates/variant-shell-overlay.html` is an experimental shell with per-card overlay replacement.
- `dependencies/bing-design/` bundles the Bing Answer/SERP design-system reference used for card UI generation.
- `examples/` contains a minimal sample input.

## What it generates

The generated output is a static HTML prototype with:

- a fixed top/header and left intention sidebar;
- a central Magazine area generated from input data;
- `dataItems` and `cardVariants` for multi-size and multi-style card variants;
- Gallery mode, drag/drop, replacement controls, badges/edit shell behavior, and image fallback.

## How to use

1. Put a JSON or JSONL data file in your project, for example:

   ```text
   data_input/my-query.json
   ```

2. Ask your AI agent to use this skill:

   ```text
   Use Magazine-maker-skill to generate a Magazine prototype from data_input/my-query.json.
   Write the output to output/my-query/index.html.
   ```

3. Preview the generated output:

   ```bash
   python3 -m http.server 8000
   ```

   Open:

   ```text
   http://localhost:8000/output/my-query/index.html
   ```

## Shell choices

- Use `templates/variant-shell.html` for the default variant matrix interaction: variants appear below the Magazine.
- Use `templates/variant-shell-overlay.html` when you want Gallery mode to show refresh buttons on Magazine cards and open same-size variant overlays.

## Required generation contract

The output `SEGMENTS.generated.queries[0]` should include:

- `dataItems`: normalized content units from the input data.
- `cardVariants`: variants grouped by `dataItemId` and size.
- `slots`: Magazine slots whose active cards point to `dataItemId` and `defaultVariantId`.

High-priority data should usually receive multiple card sizes and at least one same-size multi-style option when the data supports it.

## Design dependency

This package includes `dependencies/bing-design/`. The Magazine/card layer must be generated according to that design-system reference. If an external `bing-design` skill is installed, agents may invoke it directly; otherwise they should read the bundled reference files.

