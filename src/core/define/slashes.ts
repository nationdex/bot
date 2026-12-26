import {
  ApplicationCommandOptionType,
  ApplicationCommandType,
  type ApplicationCommandDataResolvable,
  type RESTPostAPIApplicationCommandsJSONBody,
  Collection,
} from 'discord.js';
import { ApplicationCommand, ForgeClient, ForgeExtension } from '@tryforge/forgescript';
import { slashes as slashesConfig, SlashCommandConfig, SlashSubcommandConfig } from '../../config/slash';
import { withBlacklistGuard } from './blacklistGuard';

type CommandTree = Collection<string, ApplicationCommand | CommandTree>;
// ForgeScript's add() normally stores only a command's leaf name. Keep the
// configured parent names so sibling subcommands can share a root.
const parents = new WeakMap<ApplicationCommand, string[]>();
type CommandManager = {
  commands: CommandTree;
  add(...values: unknown[]): void;
};

export interface SlashesOptions {
  path?: string;
  commands?: unknown[];
}

function register(tree: CommandTree, value: unknown): void {
  if (Array.isArray(value) || value instanceof Map) {
    for (const item of value.values()) register(tree, item);
    return;
  }
  if (!value || typeof value !== 'object') return;
  if ('default' in value) return register(tree, value.default);
  if (!(value instanceof ApplicationCommand)) {
    if ('data' in value) register(tree, new ApplicationCommand(value as ConstructorParameters<typeof ApplicationCommand>[0]));
    return;
  }

  for (const name of parents.get(value) ?? []) {
    const entry = tree.get(name);
    const children: CommandTree = entry instanceof Collection ? entry : new Collection();
    tree.set(name, children);
    tree = children;
  }
  tree.set(value.name, value);
}

type Scope = Parameters<ApplicationCommand['mustRegisterAs']>[0];

function subcommands(tree: CommandTree, config: Record<string, SlashSubcommandConfig>, scope: Scope) {
  return Object.values(config).flatMap(({ name, description, options }) => {
    const cmd = tree.get(name);
    if (!(cmd instanceof ApplicationCommand) || !cmd.mustRegisterAs(scope)) return [];
    return [{ type: ApplicationCommandOptionType.Subcommand, name, description, options: options ?? [] }];
  });
}

function serialize(tree: CommandTree, scope: Scope): ApplicationCommandDataResolvable[] {
  const commands: ApplicationCommandDataResolvable[] = [];
  for (const root of Object.values(slashesConfig) as SlashCommandConfig[]) {
    const entry = tree.get(root.name);
    if (!entry) continue;
    const options: unknown[] = [...(root.options ?? [])];
    if (entry instanceof ApplicationCommand) {
      if (!entry.mustRegisterAs(scope)) continue;
    } else {
      if (root.type !== undefined && root.type !== scope) continue;
      for (const group of Object.values(root.subcommandGroups ?? {})) {
        const children = entry.get(group.name);
        if (!(children instanceof Collection)) continue;
        const items = subcommands(children, group.subcommands, scope);
        if (items.length) options.push({
          type: ApplicationCommandOptionType.SubcommandGroup,
          name: group.name,
          description: group.description,
          options: items,
        });
      }
      options.push(...subcommands(entry, root.subcommands ?? {}, scope));
      if (!options.length) continue;
    }
    commands.push({
      type: ApplicationCommandType.ChatInput,
      name: root.name,
      description: root.description,
      options,
      integration_types: root.integration_types,
      contexts: root.contexts,
      default_member_permissions: root.default_member_permissions,
    } as ApplicationCommandDataResolvable);
  }
  return commands;
}

export function initSlashCommands(options: SlashesOptions = {}, client: ForgeClient): void {
  const manager = client.applicationCommands as unknown as CommandManager;
  const path = options.path ?? 'dist/slash';
  const tree: CommandTree = new Collection();
  register(tree, manager.commands);
  register(tree, options.commands);
  if (path) {
    // ForgeScript clears its collection on load. Merge the loaded commands last.
    client.applicationCommands.load(path);
    register(tree, manager.commands);
  }
  manager.commands = tree;
  manager.add = (...values) => register(manager.commands, values);
  client.applicationCommands.toJSON = (scope = 0) => serialize(manager.commands, scope);
}

export class Slashes extends ForgeExtension {
  public name = 'Slashes';
  public description = 'Slash command manager for Nationdex';
  public version = '1.0.0';
  public options: SlashesOptions;

  public constructor(options: SlashesOptions = {}) {
    super();
    this.options = options;
  }

  public init(client: ForgeClient): void {
    initSlashCommands(this.options, client);
  }
}

export const slashes = new Slashes();

export function SlashCommand(
  pathKey: string,
  codeOrOptions: string | { code?: string; [key: string]: unknown }
): ApplicationCommand | null {
  try {
    const parts = pathKey.split('.');
    const rootKey = parts[0];
    const root = (slashesConfig as Record<string, SlashCommandConfig>)[rootKey];

    if (!root) {
      console.warn(`[WARN] [slashes] Root command '${rootKey}' not found in slash.ts. Skipping command '${pathKey}'.`);
      return null;
    }

    const group = parts.length === 3 ? root.subcommandGroups?.[parts[1]] : undefined;
    const leaf = parts.length === 1 ? root
      : parts.length === 2 ? root.subcommands?.[parts[1]]
      : group?.subcommands[parts[2]];
    if (!leaf) {
      console.warn(`[WARN] [slashes] Unknown command '${pathKey}'. Skipping.`);
      return null;
    }
    const data = {
      type: ApplicationCommandType.ChatInput,
      name: leaf.name,
      description: leaf.description,
      options: leaf.options,
      integration_types: leaf.integration_types ?? root.integration_types,
      contexts: leaf.contexts ?? root.contexts,
      ...(leaf === root ? { default_member_permissions: root.default_member_permissions } : {}),
    };

    const options = typeof codeOrOptions === 'string' ? { code: codeOrOptions } : codeOrOptions;

    const appCmd = new ApplicationCommand({
      ...options,
      data: data as RESTPostAPIApplicationCommandsJSONBody,
      independent: root.independent ?? false,
      type: root.type,
      code: withBlacklistGuard(options.code ?? '', 'reply'),
    });

    if (parts.length > 1) parents.set(appCmd, group ? [root.name, group.name] : [root.name]);
    return appCmd;
  } catch (err) {
    console.warn(`[WARN] [slashes] Error initializing command '${pathKey}':`, err instanceof Error ? err.message : err);
    return null;
  }
}

export const slashCommand = SlashCommand;
