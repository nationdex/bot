import type { RouteDefinition } from '@nationdex/api';

const route: RouteDefinition = {
  url: 'v1/cards/:id/image',
  method: 'GET',
  code: `
  $let[id;$getParameter[0]]
  $jsonLoad[cards;$cardList]
  $arrayCreate[ids]
  $arrayForEach[cards;card;$!arrayPush[ids;$env[card;id]]]
  $if[$and[$get[id]!=;$arrayIndexOf[ids;$get[id]]!=-1];

    $sendFile[$jsonVar[config;paths.cards]/$get[id].png]
  ;
    $writeStatus[404;Not Found]
    $sendJson[{"error": "Card Not Found"}]
  ]
  `
};

export = route;
