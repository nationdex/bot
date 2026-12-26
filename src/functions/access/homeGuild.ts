import { ForgeFunction } from '@tryforge/forgescript';

const home = process.env.HOME_GUILD_ID ?? '';

export default new ForgeFunction({
  name: 'homeGuild',
  params: [],
  code: `$return[${/^\d{15,20}$/.test(home) ? home : ''}]`,
});
