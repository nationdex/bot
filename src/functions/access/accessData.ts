import { ForgeFunction } from '@tryforge/forgescript';
import { baseAccessRoles } from '../../config/variables';

export default new ForgeFunction({
  name: 'accessData',
  // Preserve configured and removed roles. The owner always retains full access.
  params: [],
  code: `
  $jsonLoad[acc;$default[$getGlobalVar[access];{}]]
  $jsonLoad[roles;$default[$env[acc;roles];{}]]
  $arrayCreate[removed]
  $if[$isArray[$env[acc;removedRoles]];$jsonLoad[removed;$env[acc;removedRoles]]]
  $jsonLoad[defaults;$decodeURIComponent[${encodeURIComponent(JSON.stringify(baseAccessRoles))}]]
  $jsonLoad[names;$jsonKeys[defaults]]
  $arrayForEach[names;role;
    $if[$and[$jsonHas[roles;$env[role]]==false;$arrayIncludes[removed;$env[role]]==false];
      $!jsonSet[roles;$env[role];$env[defaults;$env[role]]]
    ]
  ]
  $!jsonSet[roles;owner;$env[defaults;owner]]
  $!jsonSet[acc;roles;$env[roles]]
  $!jsonSet[acc;removedRoles;$env[removed]]
  $if[$jsonHas[acc;tokens]==false;$!jsonSet[acc;tokens;{}]]
  $if[$jsonHas[acc;evalChannel]==false;$!jsonSet[acc;evalChannel;""]]
  $return[$env[acc]]
  `,
});
