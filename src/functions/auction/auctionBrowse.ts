import { ForgeFunction } from '@tryforge/forgescript';
import { auctionConfig } from '../../config/auction';

export default new ForgeFunction({
  name: 'auctionBrowse',
  // Private browse panel: bullet list, filter menu, auction picker, pagination and a staff-only settle button. filter: all, mine, bidding.
  params: [
    {
      name: 'viewer',
      type: 'String',
      required: true,
    },
    {
      name: 'filter',
      type: 'String',
      required: false,
    },
    {
      name: 'page',
      type: 'String',
      required: false,
    },
  ],
  code: `
  $let[viewer;$env[viewer]]
  $let[filter;$if[$or[$env[filter]==mine;$env[filter]==bidding];$env[filter];all]]
  $let[page;$if[$and[$isNumber[$env[page]];$env[page]>0];$env[page];1]]
  $let[curName;$jsonVar[keywords;currency.plural]]
  $jsonLoad[house;$default[$getGlobalVar[auctionHouse];{}]]
  $jsonLoad[listings;$default[$env[house;auctions];{}]]
  $jsonLoad[ids;$jsonKeys[listings]]
  $let[now;$getTimestamp]
  $arrayFilter[ids;id;$env[listings;$env[id];ends]>$get[now];active]
  $jsonLoad[eligible;{}]
  $arrayForEach[active;id;
    $if[$or[$get[filter]==all;$and[$get[filter]==mine;$env[listings;$env[id];seller]==$get[viewer]];$and[$get[filter]==bidding;$env[listings;$env[id];bidder]==$get[viewer]]];
      $!jsonSet[eligible;$env[id];$env[listings;$env[id]]]
    ]
  ]
  $jsonLoad[ordered;$rankedIDs[$env[eligible];ends;asc]]
  $let[total;$arrayLength[ordered]]
  $let[pages;$max[1;$ceil[$divide[$get[total];${auctionConfig.pageSize}]]]]
  $let[page;$min[$get[page];$get[pages]]]
  $let[end;$multi[$get[page];${auctionConfig.pageSize}]]
  $arraySlice[ordered;visible;$sub[$get[end];${auctionConfig.pageSize}];$get[end]]
  $arrayMap[visible;id;
    $jsonLoad[it;$env[eligible;$env[id]]]
    $let[bids;$default[$env[it;bids];0]]
    $!jsonSet[it;price;$separateNumber[$if[$env[it;bidder]!=;$env[it;bid];$env[it;start]];,]]
    $!jsonSet[it;bidsText;$if[$get[bids]==0;no bids;$get[bids] bid$if[$get[bids]!=1;s]]]
    $!jsonSet[it;endsSec;$floor[$divide[$env[it;ends];1000]]]
    $!jsonSet[it;rel;$shortParse[$sub[$env[it;ends];$get[now]];1]]
    $return[$env[it]]
  ;items]
  $let[staff;$hasCap[$get[viewer];auction.moderate]]

  $arrayMap[items;it;
    $return[- **#$env[it;id]** · $getSpecial[$collectible[$env[it;nation];special];emoji]$appEmoji[$collectibleInfo[$env[it;colID];emoji_id]] **$collectibleInfo[$env[it;colID];name]** · $env[it;price] $get[curName] ($env[it;bidsText]) · ends <t:$env[it;endsSec]:R>]
  ;lines]
  $let[body;$arrayJoin[lines;$decodeURIComponent[%0A]]]
  $let[empty;$if[$get[filter]==mine;You have no active listings. Use \`/auction create\` to list one.;$if[$get[filter]==bidding;You are not the top bidder on any auction.;No active auctions right now. Use \`/auction create\` to list one.]]]

  $let[navId;$get[viewer]-$get[filter]]
  $addContainer[
    $addTextDisplay[## Auction House$if[$get[filter]==mine; · My listings]$if[$get[filter]==bidding; · My bids]]
    $addSeparator
    $addTextDisplay[$if[$get[total]==0;- $get[empty];$get[body]]]
    $addTextDisplay[-# $get[total] active · $arrayLength[active] in the house · page $get[page] of $get[pages]]
    $addSeparator
    $addActionRow
    $addStringSelectMenu[auction-filter-$get[navId]-1;Filter auctions]
    $addOption[All auctions;Every active auction;all;;$checkCondition[$get[filter]==all]]
    $addOption[My listings;Auctions you are selling;mine;;$checkCondition[$get[filter]==mine]]
    $addOption[My bids;Auctions where you are the top bidder;bidding;;$checkCondition[$get[filter]==bidding]]
    $addActionRow
    $if[$get[total]>0;
      $addStringSelectMenu[auction-pick-$get[navId]-$get[page];Select an auction to view]
      $arrayForEach[items;it;
        $addOption[$cropText[#$env[it;id] · $collectibleInfo[$env[it;colID];name];0;95;...];$env[it;price] $get[curName] ($env[it;bidsText]) · ends in $env[it;rel];$env[it;id];$appEmoji[$collectibleInfo[$env[it;colID];emoji_id]]]
      ]
    ;
      $addStringSelectMenu[auction-pick-$get[navId]-$get[page];No auctions to select;true]
      $addOption[Nothing to select;Pick another filter or list a $jsonVar[keywords;collectible.singular];none]
    ]
    $addActionRow
    $addButton[auction-page-$get[navId]-$sub[$get[page];1];Previous;Secondary;;$if[$get[page]<=1;true;false]]
    $addButton[auction-page-$get[navId]-index;$get[page] / $get[pages];Primary;;true]
    $addButton[auction-page-$get[navId]-$sum[$get[page];1];Next;Secondary;;$if[$get[page]>=$get[pages];true;false]]
    $if[$get[staff];
      $addButton[auction-settle-$get[navId]-$get[page];Settle expired;Danger]
    ]
  ;$jsonVar[config;accent]]
  `,
});
