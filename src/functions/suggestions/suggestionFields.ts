import { ForgeFunction } from '@tryforge/forgescript';
import { suggestionEditFields } from '../../config/suggestions';

// Feature suggestions come from a modal. Only the nation command uses slash options.
const fields = Object.entries(suggestionEditFields)
  .filter(([, field]) => field.type === 'nation' && field.kind !== 'file')
  .map(([key]) => key);

export default new ForgeFunction({
  name: 'suggestionFields',
  params: [],
  code: `
  $arrayLoad[keys;,;${fields.join(',')}]
  $arrayCreate[entries]
  $arrayForEach[keys;key;
    $let[value;$trim[$option[$env[key]]]]
    $if[$get[value]!=;
      $arrayCreate[pair]
      $!arrayPush[pair;$env[key]]
      $if[$or[$env[key]==rarity;$env[key]==health;$env[key]==attack];
        $!arrayPushJSON[pair;$get[value]]
      ;
        $!arrayPush[pair;$if[$env[key]==class;$toLowerCase[$get[value]];$get[value]]]
      ]
      $!arrayPushJSON[entries;$env[pair]]
    ]
  ]
  $return[$jsonFromEntries[entries]]
  `,
});
