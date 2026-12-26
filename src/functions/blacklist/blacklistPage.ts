import { ForgeFunction } from '@tryforge/forgescript';

export default new ForgeFunction({
  name: 'blacklistPage',
  // Returns one page of the blacklist as JSON: type, page, pages, total, body (bullet lines) and items (id, line, label, description).
  params: [
    {
      name: 'type',
      // user or guild
      type: 'String',
      required: true,
    },
    {
      name: 'page',
      // The page number
      type: 'String',
      required: true,
    },
    {
      name: 'size',
      // Entries per page
      type: 'String',
      required: false,
    },
  ],
  code: `
  $jsonLoad[rows;$searchDB[blacklist]]
  $let[type;$if[$env[type]==guild;guild;user]]
  $let[size;$if[$isInteger[$env[size]];$min[25;$max[1;$env[size]]];10]]
  $let[users;0]
  $let[guilds;0]
  $jsonLoad[entries;{}]
  $arrayForEach[rows;row;
    $jsonLoad[entry;$default[$env[row;value];{}]]
    $if[$default[$env[entry;timestamp];0]>0;
      $if[$env[row;type]==guild;$let[guilds;$sum[$get[guilds];1]]]
      $if[$env[row;type]==user;$let[users;$sum[$get[users];1]]]
      $if[$env[row;type]==$get[type];$!jsonSet[entries;$env[row;id];$env[entry]]]
    ]
  ]
  $jsonLoad[ids;$rankedIDs[$env[entries];timestamp;desc]]
  $let[total;$arrayLength[ids]]
  $let[pages;$max[1;$ceil[$divide[$get[total];$get[size]]]]]
  $let[page;$if[$isInteger[$env[page]];$max[1;$min[$env[page];$get[pages]]];1]]
  $let[end;$multi[$get[size];$get[page]]]
  $arraySlice[ids;visible;$sub[$get[end];$get[size]];$get[end]]
  $arrayCreate[lines]
  $arrayMap[visible;id;
    $jsonLoad[e;$env[entries;$env[id]]]
    $let[label;$if[$get[type]==user;$fetchUsername[$env[id]];$if[$guildExists[$env[id]];$guildName[$env[id]];]]]
    $let[subject;$if[$get[type]==user;\`$get[label]\`;\`$env[id]\`$if[$get[label]!=; $cropText[$get[label];0;37;...]]]]
    $let[reason;$default[$trim[$replaceRegex[$env[e;reason];\\\\s+;g; ]];None]]
    $!arrayPush[lines;- $get[subject] · $cropText[$get[reason];0;77;...] · by \`$fetchUsername[$env[e;moderator]]\` · <t:$floor[$divide[$env[e;timestamp];1000]]:R>]
    $arrayCreate[idPair]
    $arrayCreate[labelPair]
    $arrayCreate[descPair]
    $!arrayPush[idPair;id;$env[id]]
    $!arrayPush[labelPair;label;$cropText[$default[$get[label];$env[id]];0;97;...]]
    $!arrayPush[descPair;description;$cropText[$if[$get[label]!=;$env[id] · ]$get[reason];0;97;...]]
    $arrayCreate[fields]
    $!arrayPushJSON[fields;$env[idPair];$env[labelPair];$env[descPair]]
    $return[$jsonFromEntries[fields]]
  ;items]
  $jsonLoad[pg;{"type":"$get[type]","page":$get[page],"pages":$get[pages],"total":$get[total],"users":$get[users],"guilds":$get[guilds]}]
  $!jsonSet[pg;items;$env[items]]
  $!jsonSet[pg;body;$if[$get[total]>0;$arrayJoin[lines;$decodeURIComponent[%0A]];- No blacklisted $if[$get[type]==guild;servers;users].]]
  $return[$env[pg]]
  `,
});
