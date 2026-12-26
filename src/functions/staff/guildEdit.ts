import { ForgeFunction } from '@tryforge/forgescript';

export default new ForgeFunction({
  name: 'guildEdit',
  // Applies validated edits to a guild's spawn configuration (channel, status, weight) and returns {status,error,value} as JSON.
  params: [
    {
      name: 'guild',
      // The guild ID
      type: 'String',
      required: true,
    },
    {
      name: 'body',
      // The JSON request body
      type: 'String',
      required: false,
    },
  ],
  code: `
  $let[guild;$replace[$env[guild];null;]]
  $if[$and[$get[guild]!=;$replaceRegex[$get[guild];\\\\d{15,25};;]==]==false;
    $return[{"status":400,"error":"Invalid Discord guild ID."}]
  ]
  $if[$guildExists[$get[guild]]==false;
    $return[{"status":404,"error":"The bot is not in that Discord guild or the guild was not found."}]
  ]
  $if[$isJSON[$env[body]]==false;$return[{"status":400,"error":"Expected a JSON object."}]]
  $jsonLoad[request;$env[body]]
  $let[channelKey;$if[$jsonHas[request;channel];channel;$if[$jsonHas[request;config_channel];config_channel;spawn_channel]]]
  $let[statusKey;$if[$jsonHas[request;status];status;$if[$jsonHas[request;enabled];enabled;spawn]]]
  $let[hasChannel;$jsonHas[request;$get[channelKey]]]
  $let[hasStatus;$jsonHas[request;$get[statusKey]]]
  $let[hasWeight;$jsonHas[request;weight]]
  $if[$or[$get[hasChannel]==true;$get[hasStatus]==true;$get[hasWeight]==true]==false;
    $return[{"status":400,"error":"Send a channel, status or weight."}]
  ]
  $if[$get[hasChannel];
    $let[channel;$trim[$env[request;$get[channelKey]]]]
    $if[$get[channel]==null;$let[channel;]]
    $if[$get[channel]!=;
      $if[$replaceRegex[$get[channel];^\\\\d{15,20}$;;]!=;$return[{"status":400,"error":"Invalid channel ID."}]]
      $if[$channelExists[$get[channel]]==false;$return[{"status":400,"error":"Unknown channel."}]]
      $if[$or[$channelGuildID[$get[channel]]!=$get[guild];$isSendable[$get[channel]]==false];
        $return[{"status":400,"error":"Select a sendable channel on this server."}]
      ]
    ]
  ]
  $if[$get[hasStatus];
    $let[status;$env[request;$get[statusKey]]]
    $arrayLoad[on;,;true,enabled,enable]
    $arrayLoad[off;,;false,disabled,disable]
    $if[$and[$arrayIndexOf[on;$get[status]]==-1;$arrayIndexOf[off;$get[status]]==-1];
      $return[{"status":400,"error":"Status must be enabled or disabled."}]
    ]
  ]
  $if[$get[hasWeight];
    $let[weight;$trim[$env[request;weight]]]
    $if[$or[$isInteger[$get[weight]]==false;$get[weight]<0;$get[weight]>1000000];
      $return[{"status":400,"error":"Weight must be a whole number from 0 to 1000000."}]
    ]
  ]
  $let[lock;$mutex[acquire;spawn:$get[guild]]]
  $if[$get[lock]==;$return[{"status":409,"error":"Spawn settings are busy."}]]
  $jsonLoad[current;$getGuildVar[spawnConfig;$get[guild]]]
  $if[$get[hasChannel];$!jsonSet[current;config_channel;"$get[channel]"]]
  $if[$get[hasStatus];$!jsonSet[current;status;$if[$arrayIndexOf[on;$get[status]]!=-1;enabled;disabled]]]
  $if[$get[hasWeight];$!jsonSet[current;weight;$sum[$get[weight];0]]]
  $setGuildVar[spawnConfig;$env[current];$get[guild]]
  $!mutex[release;spawn:$get[guild];$get[lock]]
  $jsonLoad[value;{"guild":"$get[guild]","config_channel":"$env[current;config_channel]"}]
  $!jsonSet[value;status;$default[$env[current;status];enabled]]
  $!jsonSet[value;weight;$default[$env[current;weight];0]]
  $jsonLoad[result;{"status":200}]
  $!jsonSet[result;value;$env[value]]
  $return[$env[result]]
  `,
});
