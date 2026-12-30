import { SlashCommand } from '../../core/define/slashes';

export default SlashCommand('rarity.collectibles', `
  $interactionReply[Loading $jsonVar[keywords;collectible.plural] data...]

  $interactionUpdate[
    $rarityList[$option[class];$option[sort_type];1]
  ]
`);
