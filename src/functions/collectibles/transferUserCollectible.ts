import { ForgeFunction } from '@tryforge/forgescript';

export default new ForgeFunction({
  name: 'transferUserCollectible',
  // Transfer a collectible from one user to another
  params: [
    {
      name: 'receiver',
      // The ID of the user receiving the collectible
      type: 'String',
      required: true,
    },
    {
      name: 'id',
      // The ID of the collectible to transfer
      type: 'String',
      required: true,
    },
  ],
  code: `
  $let[receiver;$env[receiver]]
  $let[id;$env[id]]
  $let[author;$collectible[$get[id];author]]
  $let[colID;$collectible[$get[id];id]]
  $let[class;$collectibleInfo[$get[colID];class]]

  $arrayCreate[pair]
  $!arrayPush[pair;$get[author]]
  $!arrayPush[pair;$get[receiver]]
  $!arraySort[pair]
  $let[first;$arrayAt[pair;0]]
  $let[second;$arrayAt[pair;1]]
  $let[lockOne;$mutex[acquire;inv:$get[first]]]
  $let[lockTwo;$if[$get[second]!=$get[first];$mutex[acquire;inv:$get[second]];]]
  $jsonLoad[data;$getUserVar[userCollectibles;$get[author]]]
  $jsonLoad[userCollectibles;$env[data;collectibleIDs]]
  $jsonLoad[uniques;$env[data;unique]]
  $if[$or[$get[lockOne]==;$and[$get[second]!=$get[first];$get[lockTwo]==];$collectible[$get[id];locked]==true;$get[author]!=$authorID;$arrayIndexOf[userCollectibles;$get[id]]==-1;$getSpecial[$collectible[$get[id];special];bound]==true];
    $!mutex[release;inv:$get[first];$get[lockOne]]
    $if[$get[second]!=$get[first];$!mutex[release;inv:$get[second];$get[lockTwo]]]
    $return[false]
  ]
  $!jsonDelete[userCollectibles;$arrayIndexOf[userCollectibles;$get[id]]]
  $!jsonSet[data;collectibleIDs;$env[userCollectibles]]
  $arrayMap[userCollectibles;nat;$return[$collectible[$env[nat];id]];nids]
  $if[$arraySome[nids;n;$env[n]==$get[colID]]==false;
    $arrayFilter[uniques;u;$env[u]!=$get[colID];uniques]
    $!jsonSet[data;unique;$env[uniques]]
  ]
  $!jsonSet[data;total;$sub[$env[data;total];1]]
  $!jsonSet[data;$get[class];$sub[$env[data;$get[class]];1]]
  $!jsonSet[data;total_value;$max[$sub[$env[data;total_value];$collectibleInfo[$get[colID];weight]];0]]
  $setUserVar[userCollectibles;$env[data];$get[author]]

  $jsonLoad[data;$getUserVar[userCollectibles;$get[receiver]]]
  $jsonLoad[userCollectibles;$env[data;collectibleIDs]]
  $jsonLoad[uniques;$env[data;unique]]
  $!jsonSet[data;collectibleIDs;$arrayLength[userCollectibles];"$get[id]"]
  $if[$arraySome[uniques;u;$env[u]==$get[colID]]==false;
    $!jsonSet[data;unique;$arrayLength[uniques];$get[colID]]
  ]
  $!jsonSet[data;total;$sum[$env[data;total];1]]
  $!jsonSet[data;$get[class];$sum[$env[data;$get[class]];1]]
  $!jsonSet[data;total_value;$sum[$env[data;total_value];$collectibleInfo[$get[colID];weight]]]
  $setUserVar[userCollectibles;$env[data];$get[receiver]]

  $jsonLoad[data;$getVar[collectible;$get[id]]]
  $!jsonSet[data;author;"$get[receiver]"]
  $setVar[collectible;$get[id];$env[data]]
  $!mutex[release;inv:$get[first];$get[lockOne]]
  $if[$get[second]!=$get[first];$!mutex[release;inv:$get[second];$get[lockTwo]]]
  $return[true]
  `,
});
