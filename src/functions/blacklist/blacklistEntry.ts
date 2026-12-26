import { ForgeFunction } from '@tryforge/forgescript';

export default new ForgeFunction({
  name: 'blacklistEntry',
  // Returns the detail of one target as JSON: blacklisted, title, status (bullets) and history (bullets, newest first).
  params: [
    {
      name: 'type',
      // user or guild
      type: 'String',
      required: true,
    },
    {
      name: 'id',
      // The user or guild id
      type: 'String',
      required: true,
    },
  ],
  code: `
  $let[type;$if[$env[type]==guild;guild;user]]
  $let[raw;$if[$get[type]==guild;$getGuildVar[blacklist;$env[id]];$getUserVar[blacklist;$env[id]]]]
  $let[hist;$if[$get[type]==guild;$getGuildVar[blacklistHistory;$env[id]];$getUserVar[blacklistHistory;$env[id]]]]
  $jsonLoad[entry;$default[$get[raw];{}]]
  $arrayCreate[history]
  $if[$isArray[$get[hist]];$jsonLoad[history;$get[hist]]]
  $jsonLoad[result;{"type":"$get[type]","id":"$env[id]"}]
  $let[label;Server \`$env[id]\`]
  $if[$get[type]==user;
    $let[label;\`$fetchUsername[$env[id]]\` (\`$env[id]\`)]
  ;
    $if[$guildExists[$env[id]];$let[label;**$cropText[$guildName[$env[id]];0;57;...]** (\`$env[id]\`)]]
  ]
  $!jsonSet[result;title;## Blacklist: $get[label]]
  $!jsonSet[result;blacklisted;$checkCondition[$default[$env[entry;timestamp];0]>0]]
  $if[$env[result;blacklisted];
    $let[stamp;$floor[$divide[$env[entry;timestamp];1000]]]
    $let[reason;$default[$trim[$replaceRegex[$env[entry;reason];\\\\s+;g; ]];None]]
    $!jsonSet[result;status;- **Status:** Blacklisted
- **Reason:** $cropText[$get[reason];0;297;...]
- **Moderator:** \`$fetchUsername[$env[entry;moderator]]\` (\`$env[entry;moderator]\`)
- **Since:** <t:$get[stamp]:f> (<t:$get[stamp]:R>)]
  ;
    $!jsonSet[result;status;- **Status:** Not blacklisted]
  ]
  $arraySlice[history;recent;0;10]
  $arrayMap[recent;action;
    $let[reason;$default[$trim[$replaceRegex[$env[action;reason];\\\\s+;g; ]];None]]
    $return[- **$if[$env[action;action]==blacklist;Blacklisted;Removed]** · <t:$floor[$divide[$env[action;timestamp];1000]]:R> · by \`$fetchUsername[$env[action;moderator]]\` · $cropText[$get[reason];0;117;...]]
  ;lines]
  $if[$arrayLength[history]>10;$!arrayPush[lines;-# ...and $sub[$arrayLength[history];10] older entries]]
  $!jsonSet[result;history;$default[$arrayJoin[lines;$decodeURIComponent[%0A]];- No history]]
  $return[$env[result]]
  `,
});
