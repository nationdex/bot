import { ForgeFunction } from '@tryforge/forgescript';
import { accessCapabilities } from '../../config/access';
export default new ForgeFunction({
  name: 'accessList',
  // Describes the grants of a user, or the roles when no user is given. Requires access.manage.
  params: [
    {
      name: 'user',
      // The user id, or empty for the roles
      type: 'String',
      required: false,
    },
  ],
  code: `
  $if[$hasCap[$authorID;access.manage]==false;$return[denied]]
  $let[target;$replace[$env[user];null;]]
  $let[nl;$decodeURIComponent[%0A]]
  $if[$get[target]==;
    $jsonLoad[acc;$accessData]
    $jsonLoad[roles;$env[acc;roles]]
    $jsonLoad[names;$jsonKeys[roles]]
    $arrayMap[names;role;
      $jsonLoad[caps;$env[roles;$env[role]]]
      $return[- \`$env[role]\`: \`$arrayJoin[caps;\`, \`]\`]
    ;lines]
    $return[**Roles**
$arrayJoin[lines;$get[nl]]

**Capabilities**
\`${accessCapabilities.join('`, `')}\`

Use /access grant for a role or individual capability. Only owners can grant eval access.]
  ]
  $jsonLoad[ua;$getUserVar[userAccess;$get[target]]]
  $jsonLoad[grants;$env[ua;grants]]
  $let[who;$fetchUsername[$get[target]]]
  $if[$arrayLength[grants]==0;$return[\`$get[who]\` has no access grants.]]
  $arrayMap[grants;grant;
    $let[expiry;$default[$env[grant;expires];0]]
    $return[- \`$env[grant;subject]\` ($env[grant;kind])$if[$and[$get[expiry]>0;$get[expiry]<=$getTimestamp]; **expired**] · expires $if[$get[expiry]>0;<t:$floor[$divide[$get[expiry];1000]]:R>;never] · by \`$fetchUsername[$env[grant;by]]\`]
  ;lines]
  $return[**Access for \`$get[who]\`**
$arrayJoin[lines;$get[nl]]]
  `,
});
