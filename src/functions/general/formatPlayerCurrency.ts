import { ArgType, NativeFunction } from '@tryforge/forgescript';
const { getCurrencySettings } = require('../../../website/server/currencies') as {
  getCurrencySettings: () => Promise<{ currencies: Array<{ id: string; symbol: string }>; symbolBeforeAmount: boolean }>;
};

export default new NativeFunction({
  name: '$formatPlayerCurrency',
  description: 'Formats an amount using the symbol and placement configured in Panel Settings.',
  output: ArgType.String,
  brackets: true,
  unwrap: true,
  args: [
    { name: 'currency', description: 'Currency ID from Panel Settings', type: ArgType.String, required: true, rest: false },
    { name: 'amount', description: 'Amount to display', type: ArgType.Number, required: true, rest: false },
  ],
  async execute(ctx, [id, amount]) {
    const { currencies, symbolBeforeAmount } = await getCurrencySettings();
    const currency = currencies.find((item) => item.id === id);
    if (!currency) throw new Error('Unknown currency.');
    let symbol = currency.symbol;
    if (/^\d{17,20}$/.test(symbol)) {
      const emoji = ctx.client.emojis.cache.get(symbol);
      symbol = emoji?.toString() ?? `<:currency:${symbol}>`;
    }
    return this.success(symbolBeforeAmount ? `${symbol}${amount}` : `${amount}${symbol}`);
  },
});
