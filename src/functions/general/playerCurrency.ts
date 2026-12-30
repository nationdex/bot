import { ArgType, NativeFunction } from '@tryforge/forgescript';
const { playerCurrencyBalance } = require('../../../website/server/db') as {
  playerCurrencyBalance: (player: string, currency: string, reward: number) => Promise<number>;
};

export default new NativeFunction({
  name: '$playerCurrency',
  description: 'Reads a player currency balance or awards a positive whole amount.',
  output: ArgType.Number,
  brackets: true,
  unwrap: true,
  args: [
    { name: 'player', description: 'Discord player ID', type: ArgType.String, required: true, rest: false },
    { name: 'currency', description: 'Currency ID from Panel Settings', type: ArgType.String, required: true, rest: false },
    { name: 'reward', description: 'Amount to add, defaults to zero', type: ArgType.Number, required: false, rest: false },
  ],
  async execute(_ctx, [player, currency, reward]) {
    return this.success(await playerCurrencyBalance(String(player), String(currency), reward ?? 0));
  },
});
