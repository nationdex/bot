import { ForgeFunction } from '@tryforge/forgescript';

export default new ForgeFunction({
  name: 'rankedIDs',
  // Return IDs ordered by numeric score, keeping ties in input order.
  params: [
    {
      name: 'data',
      // The JSON data to sort.
      type: 'String',
      required: true,
    },
    {
      name: 'key',
      // The key to sort the data by.
      type: 'String',
      required: false,
    },
    {
      name: 'order',
      // The sorting order, asc or desc.
      type: 'String',
      required: false,
    },
  ],
  code: `
  $jsonLoad[items;$env[data]]
  $jsonLoad[ids;$jsonKeys[items]]
  $arrayCreate[scores]
  $arrayForEach[ids;id;
    $let[score;$if[$or[$env[key]==;$env[key]==null];$env[items;$env[id]];$env[items;$env[id];$env[key]]]]
    $if[$isNumber[$get[score]]==false;$let[score;0]]
    $if[$isArray[$env[bucket$get[score]]]==false;
      $arrayCreate[bucket$get[score]]
      $!arrayPush[scores;$get[score]]
    ]
    $!arrayPush[bucket$get[score];$env[id]]
  ]
  $arraySort[scores;ordered;$if[$env[order]==asc;asc;desc]]
  $arrayCreate[result]
  $arrayForEach[ordered;score;
    $arrayForEach[bucket$env[score];id;$!arrayPush[result;$env[id]]]
  ]
  $return[$env[result]]
  `,
});
