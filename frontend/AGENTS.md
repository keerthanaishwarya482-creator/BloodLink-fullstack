<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Frontend only: no Lovable Cloud or server code; external APIs go through src/services/* using VITE_BLOODLINK_API_URL. Why: the user asked for no backend.
- Never ship sample donors/requests/communities; show empty states when services return nothing. Why: user's no-demo-data rule.
- Light Earthy Sandal & Ruby theme only, tokens in src/styles.css. Why: chosen design.
- Keep availability persistence in availabilityService and write locally only after a configured API save succeeds; failed sharing must not appear saved.
- Keep eligibility validation and assessment in src/lib/eligibility.ts and service boundaries in src/services; retain only a session-memory status, never persist medical answers, and gate device donor profile setup on a completed check. Why: preliminary screening is not medical approval and no eligibility backend is available.
