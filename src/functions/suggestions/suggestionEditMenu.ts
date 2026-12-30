import { ForgeFunction } from '@tryforge/forgescript';
import { suggestionEditFields } from '../../config/suggestions';

export default new ForgeFunction({
  name: 'suggestionEditMenu',
  // Renders the field picker for editing a suggestion: a select menu of editable fields and a cancel button.
  params: [
    {
      name: 'id',
      // The suggestion id.
      type: 'String',
      required: true,
    },
    {
      name: 'filter',
      // The list filter code to return to.
      type: 'String',
      required: true,
    },
    {
      name: 'page',
      // The list page to return to.
      type: 'String',
      required: true,
    },
  ],
  code: `
  $let[id;$env[id]]
  $jsonLoad[suggestion;$getSuggestion[$get[id]]]
  $jsonLoad[meta;$decodeURIComponent[${encodeURIComponent(JSON.stringify(suggestionEditFields))}]]
  $jsonLoad[keys;$jsonKeys[meta]]
  $return[
    $addContainer[
      $addTextDisplay[## Edit suggestion #$get[id]
-# Pick the field to change. Editing puts the suggestion back in the review queue.]
      $addSeparator
      $addActionRow
      $addStringSelectMenu[suggestion-ef-$get[id]-$env[filter]-$env[page];Select a field to edit]
      $arrayForEach[keys;key;
        $if[$env[meta;$env[key];type]==$env[suggestion;type];
          $let[current;$env[suggestion;fields;$env[key]]]
          $if[$env[meta;$env[key];kind]==file;
            $let[desc;$if[$get[current]!=;Replace the current image;Add an image]]
          ;
            $let[desc;$if[$get[current]!=;Now: $cropText[$replace[$get[current];$decodeURIComponent[%0A]; ];0;80];Not set]]
          ]
          $addOption[$env[meta;$env[key];label];$get[desc];$env[key]]
        ]
      ]
      $addActionRow
      $addButton[suggestion-bd-$get[id]-$env[filter]-$env[page];Cancel;Secondary;↩️]
    ;$jsonVar[config;accent]]
  ]
  `,
});
