import { ForgeFunction } from '@tryforge/forgescript';
import { suggestionLimits } from '../../config/suggestions';

export default new ForgeFunction({
  name: 'suggestionList',
  // Renders the browse panel (mode browse) or the staff queue panel (mode queue): bullet list, filter menu, suggestion menu and pagination.
  params: [
    {
      name: 'mode',
      // browse (everyone) or queue (bot staff).
      type: 'String',
      required: true,
    },
    {
      name: 'filter',
      // browse: open, nations, features, mine, minenations, minefeatures or closed. queue: open, nations or features.
      type: 'String',
      required: false,
    },
    {
      name: 'page',
      // The page number, starting at 1.
      type: 'String',
      required: false,
    },
  ],
  code: `
  $let[mode;$if[$env[mode]==queue;queue;browse]]
  $let[filter;$default[$replace[$env[filter];null;];open]]
  $let[page;$default[$replace[$env[page];null;];1]]
  $let[viewer;$authorID]
  $let[nationWord;$toTitleCase[$jsonVar[keywords;collectible.singular]]]
  $let[channel;$getGlobalVar[suggestionsChannel;none]]

  $jsonLoad[labels;{"open":"All open","nations":"Open $get[nationWord]s","features":"Open features","mine":"My suggestions","minenations":"My $get[nationWord]s","minefeatures":"My features","closed":"Resolved"}]
  $let[f;$get[filter]]
  $if[$or[$jsonHas[labels;$get[f]]==false;$and[$get[mode]==queue;$get[f]!=nations;$get[f]!=features]];$let[f;open]]
  $let[type;$if[$endsWith[$get[f];nations];nation;$if[$endsWith[$get[f];features];feature;]]]
  $jsonLoad[all;$listSuggestions[$get[type]]]
  $if[$startsWith[$get[f];mine];
    $arrayFilter[all;s;$env[s;submitterId]==$get[viewer];matches]
  ;
    $let[open;$checkCondition[$get[f]!=closed]]
    $arrayFilter[all;s;$or[$env[s;status]==pending;$env[s;status]==changes_requested]==$get[open];matches]
  ]
  $let[total;$arrayLength[matches]]
  $let[pages;$max[1;$ceil[$divide[$get[total];${suggestionLimits.pageSize}]]]]
  $let[page;$if[$isInteger[$get[page]];$max[1;$min[$get[page];$get[pages]]];1]]
  $let[end;$multi[$get[page];${suggestionLimits.pageSize}]]
  $arraySlice[matches;visible;$sub[$get[end];${suggestionLimits.pageSize}];$get[end]]
  $arrayCreate[lines]
  $arrayMap[visible;s;
    $let[title;$default[$if[$env[s;type]==nation;$env[s;fields;name];$env[s;fields;title]];Untitled]]
    $let[kind;$if[$env[s;type]==nation;$get[nationWord];Feature]]
    $let[summary;$env[s;voteCount] vote$if[$env[s;voteCount]!=1;s] · $replace[$env[s;status];_; ]]
    $!arrayPush[lines;- **#$env[s;id]** · $get[kind] · **$cropText[$get[title];0;60]** · $get[summary]$if[$get[mode]==queue; · \`$fetchUsername[$env[s;submitterId]]\`]]
    $jsonLoad[opt;{}]
    $!jsonSet[opt;id;"$env[s;id]"]
    $!jsonSet[opt;name;$cropText[#$env[s;id] · $get[title];0;100]]
    $!jsonSet[opt;desc;$cropText[$get[kind] · $get[summary];0;100]]
    $return[$env[opt]]
  ;options]
  $let[p;$if[$get[mode]==queue;q;b]]

  $return[
    $addContainer[
      $addTextDisplay[## $if[$get[mode]==queue;Suggestion queue;Suggestions]
-# $get[total] result$if[$get[total]!=1;s] · $env[labels;$get[f]]]
      $addSeparator
      $addTextDisplay[$default[$arrayJoin[lines;$decodeURIComponent[%0A]];No suggestions match this filter.]]
      $if[$get[mode]==queue;
        $addSeparator
        $addTextDisplay[- **Public channel:** $if[$or[$get[channel]==none;$get[channel]==];Posting is disabled;<#$get[channel]>]
-# Pick a channel to post new suggestions with vote buttons. The bot needs to send messages and attach files there.]
      ]
      $addSeparator
      $addActionRow
      $addStringSelectMenu[suggestion-$get[p]f;Filter suggestions]
      $addOption[All open;Pending and changes requested;open;;$checkCondition[$get[f]==open]]
      $addOption[Open $get[nationWord]s;$get[nationWord] suggestions only;nations;;$checkCondition[$get[f]==nations]]
      $addOption[Open features;Features and bugs only;features;;$checkCondition[$get[f]==features]]
      $if[$get[mode]==browse;
        $addOption[My suggestions;Everything you submitted;mine;;$checkCondition[$get[f]==mine]]
        $addOption[My $get[nationWord]s;Your $get[nationWord] suggestions;minenations;;$checkCondition[$get[f]==minenations]]
        $addOption[My features;Your feature and bug suggestions;minefeatures;;$checkCondition[$get[f]==minefeatures]]
        $addOption[Resolved;Approved and denied;closed;;$checkCondition[$get[f]==closed]]
      ]
      $addActionRow
      $if[$arrayLength[options]>0;
        $addStringSelectMenu[suggestion-$get[p]s-$get[f]-$get[page];Select a suggestion]
        $arrayForEach[options;opt;
          $addOption[$env[opt;name];$env[opt;desc];$env[opt;id]]
        ]
      ;
        $addStringSelectMenu[suggestion-$get[p]s-$get[f]-$get[page];Nothing to select;true]
        $addOption[None;None;none]
      ]
      $if[$get[mode]==queue;
        $addActionRow
        $addChannelSelectMenu[suggestion-qch-$get[f]-$get[page];Set the public suggestions channel;1;1]
        $addChannelType[GuildText;GuildAnnouncement]
      ]
      $addActionRow
      $addButton[suggestion-$get[p]-$get[f]-$sub[$get[page];1];Previous;Secondary;;$if[$get[page]<=1;true;false]]
      $addButton[suggestion-pageinfo-$get[p];Page $get[page] / $get[pages];Primary;;true]
      $addButton[suggestion-$get[p]-$get[f]-$sum[$get[page];1];Next;Secondary;;$if[$get[page]>=$get[pages];true;false]]
      $if[$get[mode]==queue;
        $addButton[suggestion-qoff-$get[f]-$get[page];Disable posting;Danger;;$checkCondition[$or[$get[channel]==none;$get[channel]==]]]
      ]
    ;$jsonVar[config;accent]]
  ]
  `,
});
