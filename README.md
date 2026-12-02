# Invoice & Expense Approval Desk

A self-contained [MCP App](https://github.com/modelcontextprotocol/ext-apps) for trying an approval queue inside Cursor, Claude Desktop, VS Code, or any other host that renders MCP Apps. The queue is eight sample invoices and expenses held in memory. There is no accounting login and no network call from the UI.

Open the desk, read the exception on a bill, then approve, reject, or flag it. The view updates immediately and writes a short status back to the conversation.

## Stack

This project uses the current MCP Apps release and the MCP TypeScript SDK v2 packages it peers against:

| Package | Role |
| --- | --- |
| `@modelcontextprotocol/ext-apps` 2.0.4 | `registerAppTool`, `registerAppResource`, and the React `App` / `useApp` client |
| `@modelcontextprotocol/server` | `McpServer` and stdio |
| `@modelcontextprotocol/client` | Client used by the view and the tests |
| `@modelcontextprotocol/node` | Streamable HTTP adapter for Node |
| `@modelcontextprotocol/express` | Localhost Express app with host checks |

`@modelcontextprotocol/sdk` 1.x is the previous single package. SDK 2 split it into the packages above. The app protocol is unchanged: `open_approval_desk` declares `_meta.ui.resourceUri` as `ui://invoice-desk/approval.html`, and that resource is served as `text/html;profile=mcp-app`. The HTML, CSS, and JavaScript are bundled into one file, so the resource CSP allows no external origins.

## Sample queue

Northstar Analytics is the fictional company reviewing the queue.

| Item | Vendor | What is going on |
| --- | --- | --- |
| INV-20911 | Helios Cloud | Pending. Invoice is over purchase order PO-7781, and it is overdue. |
| INV-5520 | Meridian Counsel | Pending. $6,750 retainer with no PO, over the $2,500 review threshold. |
| INV-18804 | Apex Print Studio | Pending. Possible duplicate of paid invoice INV-18790. |
| EXP-3381 | Maya Chen / Lumen Bistro | Pending expense. Itemized receipt was not uploaded. |
| INV-10482 | Northwind Paper | Pending and clean. PO total matches. |
| INV-7733 | Harbor & Co. Equipment | Flagged. Austin tax was billed at 9.5% instead of 8.25%. |
| INV-4410 | Greenline Catering | Already approved. |
| EXP-2204 | Jordan Hale | Already rejected as a personal headphone purchase. |

Amounts in tool text are dollars. Structured totals are integer cents.

## Requirements

- Node.js 20 or newer
- An MCP Apps host if you want the view inside the chat. The tools still work as text in any MCP client.

## Build

```bash
npm install
npm run build
```

`npm run build` writes `dist/mcp-app.html` and `dist/server/main.js`. Build the UI before starting the server. The server reads that HTML file when a host asks for the `ui://` resource.

## Preview the desk without a host

The bundled page renders the same queue when it is opened directly. Approve, reject, and flag update that page only. Asking a question explains what would be sent into the chat.

```bash
npm run dev:ui
```

Open [the approval desk preview](http://127.0.0.1:43123).

To preview the built file instead of the Vite dev server:

```bash
npm run build
npm run smoke:ui
```

The smoke script opens the built HTML in headless Chromium, approves the Northwind invoice, and saves screenshots.

## Run the server

From this directory:

```bash
npm start
```

That speaks MCP on stdin and stdout. It does not print a banner, because stdout is the protocol.

Streamable HTTP, for a host that connects by URL:

```bash
npm start -- --http --port 3001
```

The MCP endpoint is `http://127.0.0.1:3001/mcp`. A health check is at `http://127.0.0.1:3001/health`. The default port is 3001. Override it with `--port`, `--port=43117`, or the `PORT` environment variable. The process listens on `127.0.0.1` unless you set `--host`.

Restart the process to drop the in-memory queue, or call `reset_demo_data`. HTTP requests in one process share that queue. Two processes do not.

Compiled entry, after `npm run build`:

```bash
node dist/server/main.js
node dist/server/main.js --http --port 3001
```

## Cursor

Build first (`npm install` and `npm run build`). In Cursor, open **Settings → MCP** and add a server, or put this in the project `.cursor/mcp.json`. Use the absolute path to `dist/server/main.js` if Cursor does not start the process in this folder.

Stdio:

```json
{
  "mcpServers": {
    "invoice-approval-desk": {
      "command": "node",
      "args": ["dist/server/main.js"]
    }
  }
}
```

HTTP, with `npm start -- --http --port 3001` already running:

```json
{
  "mcpServers": {
    "invoice-approval-desk": {
      "url": "http://127.0.0.1:3001/mcp"
    }
  }
}
```

Start a new chat and ask it to open the approval desk. A host that supports MCP Apps renders the queue under the tool call. You can approve from the view or by asking in the chat.

## Claude Desktop

Build this project first. Claude Desktop config lives at:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

Stdio, with your real project path:

```json
{
  "mcpServers": {
    "invoice-approval-desk": {
      "command": "node",
      "args": ["/absolute/path/to/invoice-approval-desk/dist/server/main.js"]
    }
  }
}
```

Quit and reopen Claude Desktop so it reloads the config. Then ask Claude to open the approval desk.

Claude's custom connector UI connects to a public HTTPS URL, not to your laptop. For HTTP mode, run `npm start -- --http --port 3001` and expose `http://127.0.0.1:3001/mcp` with a tunnel only if you mean to. The server has no authentication. Keep it on localhost unless you are the only person who can reach it.

## VS Code

This repo includes `.vscode/mcp.json` for stdio. Build first, then in VS Code open the MCP servers view and start **invoice-approval-desk**. GitHub Copilot and other VS Code MCP clients that support apps will call the tools. The UI renders in hosts that implement MCP Apps.

HTTP instead of stdio:

```json
{
  "servers": {
    "invoice-approval-desk": {
      "type": "http",
      "url": "http://127.0.0.1:3001/mcp"
    }
  }
}
```

Start the HTTP server before the client connects.

## Prompts to try

- Open the invoice approval desk.
- Show me the items that need attention, and explain the worst exception.
- Why was the Helios Cloud invoice flagged?
- Get the full detail for EXP-3381. What is missing?
- Approve the Northwind Paper invoice. The PO matches.
- Reject Jordan Hale's headphone expense and note that it is a personal purchase.
- Flag the Harbor equipment invoice for follow-up until they fix the Austin tax.
- Code the Meridian retainer to Professional Services and tell me whether it is over the review threshold.
- Reset the demo queue.

Inside the view, **Approve**, **Reject**, and **Flag for Follow-up** call `decide_invoice` through the host. **Ask about this invoice** sends the question into the chat with `ui/message`. Decisions also update the host's model context so the next turn knows what changed.

## Tools

| Tool | What it does |
| --- | --- |
| `open_approval_desk` | Opens the UI. Optional `status`, `severity`, and `attentionOnly` choose the first filter. |
| `list_invoices` | Lists items. Filters: `status`, `severity`, `vendor`, `query`, `attentionOnly`. |
| `get_invoice` | One item, with line items and exception text. |
| `decide_invoice` | `approve`, `reject`, or `flag`, plus optional `note` and `glCategory`. |
| `reset_demo_data` | Restores the eight sample items. |

GL categories: Office Supplies, Software & Cloud, Travel & Meals, Professional Services, Facilities & Equipment, Marketing, Employee Reimbursement.

## Checks

```bash
npm test
npm run typecheck
npm run smoke:ui
```

`npm test` builds the UI, then checks the store, every tool, the `ui://` resource MIME type, `_meta.ui.resourceUri`, and approve / reject / flag / reset. It also connects over Streamable HTTP on an ephemeral port.

## Development

```bash
npm run dev:ui      # Vite preview on port 43123
npm run build:ui    # dist/mcp-app.html only
npm run build:server
npm start -- --http --port 3001
```

The view source is `src/ui`. `src/domain` is the queue, shared by the server and the standalone preview. `src/server` registers the tools and the resource.
