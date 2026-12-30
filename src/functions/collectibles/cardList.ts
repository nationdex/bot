import { ForgeFunction } from '@tryforge/forgescript';

export default new ForgeFunction({
  name: 'cardList',
  // Lists the card backgrounds in the cards folder as a JSON array of {id, name, file, url, nationsCount}.
  params: [
  ],
  code: `
  $let[dir;$jsonVar[config;paths.cards]]
  $arrayCreate[files]
  $if[$isDirectory[$get[dir]];$jsonLoad[files;$readDir[$get[dir]]]]
  $arraySort[files;sorted]
  $jsonLoad[nations;$collectiblesData[collectibles]]
  $jsonLoad[ids;$jsonKeys[nations]]
  $jsonLoad[counts;{}]
  $arrayForEach[ids;nation;
    $let[regime;$env[nations;$env[nation];regime]]
    $if[$get[regime]!=;$!jsonSet[counts;$get[regime];$sum[$default[$env[counts;$get[regime]];0];1]]]
  ]
  $arrayMap[sorted;file;
    $if[$endsWith[$toLowerCase[$env[file]];.png];
      $let[id;$cropText[$env[file];0;$sub[$charCount[$env[file]];4]]]
      $jsonLoad[item;{}]
      $!jsonSet[item;id;"$get[id]"]
      $!jsonSet[item;name;"$toUpperCase[$cropText[$get[id];0;1]]$replace[$cropText[$get[id];1;$charCount[$get[id]]];_; ]"]
      $!jsonSet[item;file;$env[file]]
      $!jsonSet[item;url;/v1/cards/$encodeURIComponent[$get[id]]/image]
      $!jsonSet[item;nationsCount;$default[$env[counts;$get[id]];0]]
      $return[$env[item]]
    ]
  ;cards]
  $return[$env[cards]]
  `,
});
