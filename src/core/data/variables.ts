import { DataBase } from '@nationdex/db/database';
import { DB } from '@nationdex/db';
import { ForgeClient, ForgeExtension } from '@tryforge/forgescript';
import { variables as defaults } from '../../config/variables';

export interface VariablesOptions {
  db?: DB;
  defaults?: Record<string, unknown>;
}

export async function syncVariables(): Promise<boolean> {
  try {
    await DataBase.whenReady();
    const values: Record<string, unknown> = defaults;
    for (const name of Object.keys(defaults)) {
      const data = (await DataBase.get({ name, type: 'custom' }))?.value;
      if (data == null) continue;
      let value: unknown = data;
      if (typeof data === 'string') {
        try {
          value = JSON.parse(data);
        } catch {
          // Plain text variables do not need JSON decoding.
        }
      }
      const previous = values[name];
      values[name] = value && typeof value === 'object' && !Array.isArray(value)
        ? { ...(previous && typeof previous === 'object' ? previous : {}), ...value }
        : value;
    }
    return true;
  } catch (err) {
    console.error('Failed to synchronize variables from database:', err);
    return false;
  }
}

export async function initVariables(options: VariablesOptions = {}, _instance: ForgeClient): Promise<void> {
  (options.db ?? DB).variables(options.defaults ?? defaults);
  if (!(await syncVariables())) throw new Error('Database variables are unavailable.');
}

export class Variables extends ForgeExtension {
  public name = 'Variables';
  public description = 'Variables manager for Nationdex';
  public version = '1.0.0';
  public options: VariablesOptions;

  public constructor(options: VariablesOptions = {}) {
    super();
    this.options = options;
  }

  public async init(client: ForgeClient, db?: DB): Promise<void> {
    await initVariables({ ...this.options, db: db ?? this.options.db }, client);
  }

  public async sync(): Promise<void> {
    await syncVariables();
  }
}

export const variables = new Variables();
