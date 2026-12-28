import { command } from '../../core/define/commands';

// Nations are matched once: reading the catalog for every owned catch outlasts Discord's 3 second limit.
export default command('autocomplete.collectibles', `
  $onlyIf[$and[$applicationCommandName==$jsonVar[keywords;collectible.plural];$focusedOptionName==$jsonVar[keywords;collectible.singular]]]
  
  $jsonLoad[userCollectibles;$getUserData[$authorID;collectibleIDs]]
  $let[val;$replace[$toLowerCase[$focusedOptionValue];#;]]
  
  $if[$get[val]!=;
    $jsonLoad[catalog;$collectiblesData[collectibles]]
    $jsonLoad[nations;$jsonKeys[catalog]]
    $arrayFilter[nations;id;$or[$checkContains[$toLowerCase[$collectibleInfo[$env[id];name]];$get[val]];$checkContains[$toLowerCase[$collectibleInfo[$env[id];short_name]];$get[val]];$checkContains[$toLowerCase[$collectibleInfo[$env[id];translations;,]];$get[val]];$checkContains[$toLowerCase[$collectibleInfo[$env[id];catch_names;,]];$get[val]]];matched]
    $arrayFilter[userCollectibles;nat;$or[$checkContains[$toLowerCase[$env[nat]];$get[val]];$arrayIndexOf[matched;$collectible[$env[nat];id]]!=-1];found]
    $jsonLoad[userCollectibles;$env[found]]
  ]
  
  $arraySlice[userCollectibles;userCollectibles;0;25]
  
  $onlyIf[$arrayLength[userCollectibles]>0;
    $addChoice[You don't have any $jsonVar[keywords;collectible.plural];null]
  ]
      
  $arrayForEach[userCollectibles;nat;
    $let[colID;$collectible[$env[nat];id]]
    $addChoice[#$env[nat]: $getSpecial[$collectible[$env[nat];special];emoji] $collectibleInfo[$get[colID];name] | ($collectible[$env[nat];attack] $collectible[$env[nat];health]) | $parseDate[$collectible[$env[nat];timestamp];Locale];$env[nat]]
  ]
`);
