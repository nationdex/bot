import { command } from '../../core/define/commands';

export default command('catch', `
  $let[ctbl;$spawnConfig[collectible]]
  $onlyIf[$get[ctbl]!=]
  $onlyIf[$channelID==$spawnConfig[channel]]
  
  $jsonLoad[names;$collectibleInfo[$get[ctbl];catch_names]]
  $jsonLoad[trNames;$collectibleInfo[$get[ctbl];translations]]
  $let[msg;$toLowerCase[$message]]
  
  $onlyIf[$and[$or[$arrayIncludes[names;$get[msg]];$arrayIncludes[trNames;$get[msg]]];$spawnConfig[caught_by]==]]
  
  $let[spawnMessage;$spawnConfig[message]]
  $let[caughtin;$sub[$getMessage[$channelID;$messageID;timestamp];$spawnConfig[timestamp]]]
  $let[spawnLock;$mutex[acquire;spawn:$guildID]]
  $if[$or[$spawnConfig[caught_by]!=;$spawnConfig[message]!=$get[spawnMessage];$spawnConfig[collectible]!=$get[ctbl]];
    $!mutex[release;spawn:$guildID;$get[spawnLock]]
    $stop
  ]
  $jsonLoad[config;$getGuildVar[spawnConfig]]
  $!jsonSet[config;caught_by;"$authorID"]
  $!jsonSet[config;caught_in;"$get[caughtin]"]
  $setGuildVar[spawnConfig;$env[config]]
  $!mutex[release;spawn:$guildID;$get[spawnLock]]
  
  $jsonLoad[event;$specialEvent[roll;$getGlobalVar[specials];$env[config;special];$get[ctbl]]]
  $addUserCollectible[$authorID;$get[ctbl];{
    "id": "$get[ctbl]",
    "author": "$authorID",
    "attack": "$env[config;attack]",
    "health": "$env[config;health]",
    "attack_type": "$if[$env[config;attack]>=$collectibleInfo[$get[ctbl];attack];buffed;nerfed]",
    "health_type": "$if[$env[config;health]>=$collectibleInfo[$get[ctbl];health];buffed;nerfed]",
    "special": "$env[event;id]",
    "card": "$default[$env[event;card];$collectibleInfo[$get[ctbl];regime]].png",
    "timestamp": "$getMessage[$channelID;$messageID;timestamp]",
    "caught_in": "$get[caughtin]"
  }]
  
  $if[$channelHasPerms[$channelID;$botID;ReadMessageHistory];$reply]
Congratulations <@$authorID>! You caught a $collectibleInfo[$get[ctbl];class] $appEmoji[$collectibleInfo[$get[ctbl];emoji_id]] **$collectibleInfo[$get[ctbl];name]**!$if[$env[event;announcement]!=;
$env[event;announcement]]
\`$env[config;attack_bonus]%\` / \`$env[config;health_bonus]%\`
-# Caught in $shortParse[$get[caughtin];-1]
`);
