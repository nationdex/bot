import { ArgType, NativeFunction } from '@tryforge/forgescript';
import { prepareSpecial, rollSpecial } from './specialEvents';

export default new NativeFunction({
  name: '$specialEvent',
  description: 'Validate a catalog schedule or draw a custom special for a successful catch.',
  output: ArgType.String,
  brackets: true,
  unwrap: true,
  args: [
    { name: 'mode', description: 'validate or roll', type: ArgType.String, rest: false, required: true },
    { name: 'catalog', description: 'Custom specials', type: ArgType.String, rest: false, required: true },
    { name: 'forced', description: 'Explicit spawn override', type: ArgType.String, rest: false, required: false },
    { name: 'nation', description: 'Caught nation ID', type: ArgType.String, rest: false, required: false },
  ],
  execute(ctx, [mode, data, forced, nation]) {
    try {
      const catalog = JSON.parse(data || '{}') ?? {};
      const result =
        mode === 'roll'
          ? rollSpecial(catalog, forced === 'null' ? '' : forced || '', Date.now(), Math.random, nation || '')
          : prepareSpecial(
              catalog,
              JSON.parse(String(ctx.getEnvironmentKey('body'))),
              String(ctx.getEnvironmentKey('op')) === 'cardEdit' ? String(ctx.getEnvironmentKey('id')) : undefined,
            );
      return this.success(JSON.stringify(result));
    } catch {
      return this.success(JSON.stringify(mode === 'roll' ? rollSpecial({}) : { error: 'Invalid special data.' }));
    }
  },
});
