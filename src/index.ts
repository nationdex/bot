import { acquireDatabase } from './core/databaseAccess';
import { getPgliteAssets } from './core/runtime/native';
import { DataBase } from '@nationdex/db/database';

import { get_forgescriptNative, get_forgescriptEvents, get_canvasFunctions, get_botFunctions, get_botCommands, get_botSlash } from './bundle-imports';
require('@tryforge/forgescript/dist/functions/recursiveReaddirSync').default = () => [];

import { ForgeCanvas } from '@tryforge/forge.canvas';
import { API, apiFunctions } from '@nationdex/api';
import { extrasAllowedOrigins, loadExtras } from './core/extras';
import { DB } from '@nationdex/db';
import { functions as dbFunctions } from '@nationdex/db/functions';
import { ForgeClient, FunctionManager, EventManager } from '@tryforge/forgescript';
import {
  variables,
  collectibles,
  initCommands,
  initSlashCommands,
} from './core';
import { evalFunctions } from './core/runtime/evalRunner';
import specialEvent from './core/specialNative';
import { startPanel } from './core/panel';

const apiOptions = {
  path: 'src/api_routes',
  port: parseInt(process.env.API_PORT || '2222', 10),
  cors: {
    origins: extrasAllowedOrigins,
    pathPrefix: ['/v1/extras', '/v1/discovery'],
  },
};
const api = new API(apiOptions);

const canvas = new ForgeCanvas();

const getReq = <T>(arr: T[]) => arr.map(a => (a as { default?: T }).default ?? a).filter(Boolean);

// Register native and extension functions before initializing client
FunctionManager.addMany(getReq(get_forgescriptNative()));
FunctionManager.addMany(getReq(get_canvasFunctions()));
FunctionManager.addMany(dbFunctions);
FunctionManager.addMany(apiFunctions);
FunctionManager.addMany(evalFunctions);
FunctionManager.addMany([specialEvent]);

let databaseStarted = false;
let closing = false;
async function shutdown(status: number) {
  if (closing) return;
  closing = true;
  if (!databaseStarted) process.exit(status);
  const deadline = setTimeout(() => process.exit(1), 30000);
  deadline.unref();
  try {
    await DataBase.close();
    console.log('database connection closed');
  } catch (error) {
    console.error('Database shutdown failed:', error);
    status = 1;
  }
  process.exit(status);
}

async function main() {
  const token = process.env.TOKEN;
  if (!token || token.trim() === '' || token === 'YOUR_DISCORD_APP_TOKEN') {
    throw new Error('Discord bot token is missing or not configured. Please set a valid TOKEN in your .env file.');
  }

  const folder = process.env.DATABASE_FOLDER || './database';
  const assets = getPgliteAssets();
  // Keep the directory locked until the process exits, even during shutdown.
  await acquireDatabase(folder, assets);
  const db = new DB({ folder, assets });
  const dex = new ForgeClient({
    intents: [
      'Guilds',
      'GuildMessages',
      'MessageContent',
    ],
    prefixes: ['<@$botID>', '$callFunction[jsonVar;config;prefix]'],
    extensions: [
      canvas,
      db,
    ],
  });
  databaseStarted = true;

  // Register client events
  EventManager.Loaded['native'] = {};
  for (const req of getReq(get_forgescriptEvents())) {
    EventManager.Loaded['native'][req.name] = req;
  }

  dex.options.events = [
    'messageCreate',
    'interactionCreate',
    'clientReady',
    'guildCreate',
  ];
  dex.events.load('native', dex.options.events);

  process.once('SIGINT', () => void shutdown(0));
  process.once('SIGTERM', () => void shutdown(0));
  process.on('unhandledRejection', (reason) => {
    console.error('[FATAL] Unhandled Promise Rejection:', reason);
    void shutdown(1);
  });
  process.on('uncaughtException', (error) => {
    console.error('[FATAL] Uncaught Exception:', error);
    void shutdown(1);
  });

  await DataBase.whenReady();
  await variables.init(dex, db);
  await collectibles.init(dex);

  // Load custom bot functions
  for (const fn of getReq(get_botFunctions())) {
    dex.functions.add(fn);
  }

  // Load commands (bundled)
  dex.commands.add(...getReq(get_botCommands()));
  initCommands({ path: '' }, dex);

  // Load slash commands (bundled)
  initSlashCommands({ path: '', commands: getReq(get_botSlash()) }, dex);

  await loadExtras(dex);
  api.init(dex);

  await dex.login(token);
  // The bot must keep running if the panel cannot start (for example in a compiled binary without website/).
  await startPanel(dex).catch((err) => console.error('Admin panel failed to start:', err));
}

main().catch((err) => {
  console.error('Fatal initialization error:', err);
  void shutdown(1);
});
