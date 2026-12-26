import { slashes } from '../../config/slash';
import { expect, test } from 'bun:test';
import { type ForgeClient, FunctionManager, RegistrationType } from '@tryforge/forgescript';
import { initSlashCommands, SlashCommand } from './slashes';

test('registration retains siblings and keeps staff commands guild-only across reloads', () => {
  FunctionManager.loadNative();
  const client = { applicationCommands: { commands: new Map() } } as unknown as ForgeClient;
  const commands = ['auction.browse', 'admin.blacklist.add', 'admin.blacklist.remove']
    .map(name => SlashCommand(name, 'test'));
  initSlashCommands({ path: '', commands }, client);
  const manager = client.applicationCommands;
  manager.add(SlashCommand('auction.create', 'test')!);
  initSlashCommands({ path: '' }, client);
  expect(manager.toJSON(RegistrationType.Global)).toMatchObject([
    { name: 'auction', options: [{ name: 'create' }, { name: 'browse' }] },
  ]);
  expect(manager.toJSON(RegistrationType.Guild)).toMatchObject([
    { name: 'admin', options: [{ name: 'blacklist', options: [{ name: 'add' }, { name: 'remove' }] }] },
  ]);
});

test('nations progress is the single collection list and completion command', () => {
  const root = slashes.collectibles;
  expect(root.name).toBe('nations');
  const names = Object.values(root.subcommands!).map(command => command.name);
  expect(names.filter(name => ['progress', 'list', 'completion'].includes(name))).toEqual(['progress']);
  expect(root.subcommands!.progress.description).toContain('owned and missing');
});
