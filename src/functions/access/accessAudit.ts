import { ForgeFunction } from '@tryforge/forgescript';

export default new ForgeFunction({
  name: 'accessAudit',
  // Lists the most recent access audit entries. Requires access.manage.
  params: [
    {
      name: 'limit',
      // Maximum entries
      type: 'String',
      required: false,
    },
  ],
  code: `
  $if[$hasCap[$authorID;access.manage]==false;$return[denied]]
  $jsonLoad[log;$getGlobalVar[accessAudit]]
  $if[$arrayLength[log]==0;$return[No audit entries.]]
  $let[limit;$if[$isInteger[$env[limit]];$min[25;$max[1;$env[limit]]];10]]
  $arraySlice[log;recent;0;$get[limit]]
  $arrayMap[recent;entry;
    $let[actor;$env[entry;actor]]
    $let[target;$env[entry;target]]
    $let[who;$fetchUsername[$get[actor]]]
    $return[- <t:$floor[$divide[$env[entry;at];1000]]:R> \`$get[who]\` **$env[entry;action]**$if[$get[target]!=; → \`$fetchUsername[$get[target]]\`]$if[$env[entry;detail]!=; · $cropText[$env[entry;detail];0;120]]]
  ;lines]
  $return[**Recent access audit**
$arrayJoin[lines;$decodeURIComponent[%0A]]]
  `,
});
