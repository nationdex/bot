import { ForgeFunction } from '@tryforge/forgescript';

export default new ForgeFunction({
  name: 'getSpecial',
  // Get information about a special from the "specials" variable
  params: [
    {
      name: 'name',
      // name of the special
      type: 'String',
      required: true,
    },
    {
      name: 'value',
      // Value or info to retrieve.
      type: 'String',
      required: false,
    },
  ],
  code: `
  $let[ev;$env[name]]
  $let[val;$env[value]]
  $if[$or[$get[ev]==;$get[ev]==null];$return[]]
  $jsonLoad[specials;$getGlobalVar[specials]]
  $if[$jsonHas[specials;$get[ev]]!=true;$return[]]
  $jsonLoad[special;$env[specials;$get[ev]]]

  $if[$and[$get[val]==emoji;$env[special;hidden]==true];$return[]]
  $if[$get[val]==bound;$return[$and[$jsonHas[special;tradeable];$env[special;tradeable]==false]]]
  $return[$if[$get[val]!=;$env[special;$get[val]];$env[special]]]
  `,
});
