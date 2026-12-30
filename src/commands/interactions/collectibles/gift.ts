import { command } from '../../../core/define/commands';

export default command('interaction.collectibles.gift', `
  $arrayLoad[cid;-;$customID]
  $onlyIf[$arrayAt[cid;0]==gift]
  $onlyIf[$arrayAt[cid;2]==$authorID;
    $err[not_author;true]
  ]
  
  $let[act;$arrayAt[cid;1]]
  
  $ifx[
    $if[$get[act]==confirm;
      $let[user;$arrayAt[cid;3]]
      $let[id;$arrayAt[cid;4]]
      $let[colID;$collectible[$get[id];id]]
      
      $onlyIf[$transferUserCollectible[$get[user];$get[id]]==true;
        $interactionUpdate[This catch is no longer eligible for gifting.]
      ]
      
      $interactionUpdate[
        $addContainer[
          $addTextDisplay[Gifted **#$get[id] $getSpecial[$collectible[$get[id];special];emoji]$appEmoji[$collectibleInfo[$get[colID];emoji_id]] $collectibleInfo[$get[colID];name]** to **$userDisplayName[$get[user]]**
-# ATK: **$collectible[$get[id];attack]** ($collectible[$get[id];attack_type]) / HP: **$collectible[$get[id];health]** ($collectible[$get[id];health_type])]
        ;#00FF00]
      ]
    ]
    $elseIf[$get[act]==cancel;
      $interactionUpdate[
        $addContainer[
          $addTextDisplay[$randomText[Aw, why couldn't you give the poor child a $jsonVar[keywords;collectible.singular]? :(;Good choice! They didn't deserve it anyway;No way... You gave them hope and then rejected it?]]
        ;#FF0000]
      ]
    ]
  ]
`);
