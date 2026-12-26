import { ForgeFunction } from '@tryforge/forgescript';

export default new ForgeFunction({
  name: 'rarityList',
  // Rank nations by spawn weight and render the requested page.
  params: [
    {
      name: 'class',
      // Rarity class of collectibles.
      type: 'String',
      required: false,
    },
    {
      name: 'sortType',
      // Sorting type of the list.
      type: 'String',
      required: false,
    },
    {
      name: 'page',
      // The page number to show.
      type: 'String',
      required: false,
    },
  ],
  code: `
  $jsonLoad[classes;$collectiblesData[classes]]
  $let[class;$if[$arrayIncludes[classes;$env[class]];$env[class]]]
  $let[sortType;$if[$env[sortType]==asc;asc;desc]]
  $let[page;$default[$replace[$env[page];null;];1]]
  $let[maxperpage;15]
  $let[stInd;$multi[$get[maxperpage];$sub[$get[page];1]]]
  $let[endInd;$multi[$get[maxperpage];$get[page]]]

  $jsonLoad[collectibles;$collectiblesData[collectibles]]
  $jsonLoad[ids;$jsonKeys[collectibles]]
  $if[$get[class]!=;
    $arrayForEach[ids;nid;$if[$env[collectibles;$env[nid];class]!=$get[class];$!jsonDelete[collectibles;$env[nid]]]]
  ]
  $jsonLoad[ids;$rankedIDs[$env[collectibles];rarity;$get[sortType]]]
  $if[$arrayLength[ids]<1;
    $return[$err[No $jsonVar[keywords;collectible.plural] found;true]]
  ]
  $let[totalRarity;$math[$collectiblesData[rarity;+]]]
  $let[pages;$ceil[$divide[$arrayLength[ids];$get[maxperpage]]]]
  $arraySlice[ids;visible;$get[stInd];$get[endInd]]
  $arrayMap[visible;id;
    $return[$appEmoji[$env[collectibles;$env[id];emoji_id]] **$env[collectibles;$env[id];name]**: \`$cropText[$math[($env[collectibles;$env[id];rarity]/$get[totalRarity])*100];0;5]%\`]
  ;display]

  $return[
    $addContainer[
      $addSection[
        $addTextDisplay[## Rarity List of $jsonVar[keywords;collectible.plural]
-# Total $arrayLength[ids] $jsonVar[keywords;collectible.plural]]
        $addThumbnail[$userAvatar[$botID]]
      ]
      $addTextDisplay[$arrayJoin[display;
      ]]
    ;$jsonVar[config;accent]]
    $addActionRow
    $addButton[pages-rarity-$authorID-$sub[$get[page];1]-collectibles-$get[class]-$get[sortType];Previous;Secondary;;$checkCondition[$get[page]==1]]
    $addButton[pages-rarity-$authorID-index;$get[page] / $get[pages];Primary;;true]
    $addButton[pages-rarity-$authorID-$sum[$get[page];1]-collectibles-$get[class]-$get[sortType];Next;Secondary;;$checkCondition[$get[page]==$get[pages]]]
  ]
  `,
});
