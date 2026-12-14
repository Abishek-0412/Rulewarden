// Starts the installed rulewarden-mcp over stdio and prints check_changes for the given project.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const project = process.argv[2];
const sdk = (p) => pathToFileURL(createRequire(join(project, 'package.json')).resolve(`@modelcontextprotocol/sdk/${p}`)).href;
const { Client } = await import(sdk('client/index.js'));
const { StdioClientTransport } = await import(sdk('client/stdio.js'));
const client = new Client({ name: 'pack-check', version: '1' });
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: [join(project, 'node_modules/@abishek-0412/rulewarden-mcp/dist/cli.js')],
    cwd: project,
  }),
);
const result = await client.callTool({ name: 'check_changes', arguments: { scope: 'staged' } });
console.log(result.content[0].text);
await client.close();
