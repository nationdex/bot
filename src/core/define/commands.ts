import { BaseCommand, ForgeClient, ForgeExtension } from '@tryforge/forgescript';
import { commands as commandsConfig, type CommandConfig } from '../../config/commands';
import { GUARDED_EVENTS, withBlacklistGuard } from './blacklistGuard';

export interface CommandsOptions {
  path?: string;
}

let client: ForgeClient | null = null;
let path = 'dist/commands';

export function initCommands(options: CommandsOptions = {}, instance: ForgeClient): void {
  client = instance;
  path = options.path !== undefined ? options.path : 'dist/commands';
  if (path) {
    client.commands.load(path);
  }
}

const initializer = initCommands;

export class Commands extends ForgeExtension {
  public name = 'Commands';
  public description = 'Command manager for Nationdex';
  public version = '1.0.0';
  public options: CommandsOptions;

  public constructor(options: CommandsOptions = {}) {
    super();
    this.options = options;
  }

  public init(client: ForgeClient): void {
    initializer(this.options, client);
  }
}

export const commands = new Commands();

export function command(
  pathKey: string,
  codeOrOptions: string | { code?: string; [key: string]: unknown }
): BaseCommand<string> | null {
  const parts = pathKey.split('.');
  let entry: unknown = commandsConfig;
  for (const part of parts) {
    if (entry && typeof entry === 'object' && Object.hasOwn(entry, part)) {
      entry = Reflect.get(entry, part);
    } else {
      entry = undefined;
      break;
    }
  }

  const cfg = (entry ?? Reflect.get(commandsConfig, pathKey)) as CommandConfig | undefined;

  if (!cfg) {
    console.warn(`[WARN] [commands] Command configuration for '${pathKey}' not found in commands.ts. Skipping.`);
    return null;
  }

  const options = typeof codeOrOptions === 'string' ? { code: codeOrOptions } : codeOrOptions;

  const type = typeof options.type === 'string' ? options.type : cfg.type;
  if (!type) throw new Error('Missing event type for ' + pathKey);
  return new BaseCommand({
    ...cfg,
    ...options,
    type,
    code: GUARDED_EVENTS.has(type) ? withBlacklistGuard(options.code ?? '', 'silent') : (options.code ?? ''),
  });
};
