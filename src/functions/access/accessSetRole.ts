import { ForgeFunction } from '@tryforge/forgescript';
import { accessCapabilities } from '../../config/access';
export default new ForgeFunction({
  name: 'accessSetRole',
  // Creates or replaces a role from a comma separated capability list. Returns a status.
  params: [
    {
      name: 'name',
      // The role name
      type: 'String',
      required: true,
    },
    {
      name: 'capabilities',
      // Comma separated capabilities
      type: 'String',
      required: true,
    },
  ],
  code: `
  $let[actor;$authorID]
  $let[name;$trim[$env[name]]]
  $if[$hasCap[$get[actor];access.manage]==false;$return[denied]]
  $if[$accessRate[$get[actor]]==rate;$return[rate]]
  $if[$or[$get[name]==;$get[name]==constructor;$get[name]==prototype];$return[invalid]]
  $if[$replaceRegex[$get[name];$decodeURIComponent[${encodeURIComponent('^[a-z][a-z0-9_-]{1,31}$')}];;]!=;$return[invalid]]
  $if[$get[name]==owner;$return[protected]]
  $arrayLoad[known;,;${accessCapabilities.join(',')}]
  $arrayLoad[requested;,;$env[capabilities]]
  $arrayCreate[capList]
  $arrayForEach[requested;rawCap;
    $let[cap;$trim[$env[rawCap]]]
    $if[$and[$get[cap]!=;$arrayIncludes[capList;$get[cap]]==false];
      $!arrayPush[capList;$get[cap]]
    ]
  ]
  $if[$arrayLength[capList]==0;$return[unknown]]
  $if[$arrayEvery[capList;cap;$or[$env[cap]==*;$arrayIncludes[known;$env[cap]];$and[$endsWith[$env[cap];.*];$arraySome[known;c;$startsWith[$env[c];$cropText[$env[cap];0;$sub[$charCount[$env[cap]];1]]]]]]]==false;$return[unknown]]
  $let[caps;$jsonStringify[capList]]
  $let[verdict;$accessCheck[$accessCaps[$get[actor]];$get[caps]]]
  $if[$get[verdict]!=ok;$return[$get[verdict]]]
  $jsonLoad[current;$accessData]
  $jsonLoad[curRoles;$if[$jsonHas[current;roles];$env[current;roles];{}]]
  $let[existing;$if[$jsonHas[curRoles;$get[name]];$env[curRoles;$get[name]];]]
  $if[$get[existing]!=;
    $let[oldVerdict;$accessCheck[$accessCaps[$get[actor]];$get[existing]]]
    $if[$get[oldVerdict]!=ok;$return[$get[oldVerdict]]]
  ]
  $let[lock;$mutex[acquire;access]]
  $jsonLoad[acc;$accessData]
  $!jsonSet[acc;roles;$get[name];$env[capList]]
  $jsonLoad[remRoles;$if[$jsonHas[acc;removedRoles];$env[acc;removedRoles];{}]]
  $if[$isArray[$env[remRoles]];
    $arrayFilter[remRoles;n;$env[n]!=$get[name];filteredRem]
    $!jsonSet[acc;removedRoles;$env[filteredRem]]
  ]
  $setGlobalVar[access;$env[acc]]
  $!mutex[release;access;$get[lock]]
  $!accessLog[$get[actor];role-set;;$get[name]: $get[caps]]
  $if[$accessSensitive[$get[caps]];
    $!accessNotify[Role \`$get[name]\` was changed by \`$fetchUsername[$get[actor]]\`: $get[caps].]
  ]
  $return[ok]
  `,
});
