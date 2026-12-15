// Shared account defaults, model pigments and picker labels.
export const PALETTE = [
  ['奶糖黄', 0xffdc54, 0xffb94c, 0xffbf9a, 0xcd770d],
  ['蜜桃粉', 0xffa6bd, 0xff748d, 0xff827a, 0xcc576c],
  ['薄荷绿', 0x90efcb, 0x56d1aa, 0xffb29e, 0x39967e],
  ['晴空蓝', 0x87d3ff, 0x619afa, 0xffafad, 0x4179bd],
  ['香芋紫', 0xcab0ff, 0xa583f2, 0xff9fb6, 0x8456c5],
  ['奶油白', 0xfff2d8, 0xffd5af, 0xffb4ad, 0xc38a58],
];
export const AVATARS = { peach: '蜜桃团团', diver: '潜水员' };
export function validLook({ avatar, color }) {
  return (
    (avatar === 'peach' || avatar === 'diver') &&
    Number.isInteger(color) &&
    color >= 0 &&
    color < PALETTE.length
  );
}
export function lookOf(user) {
  return validLook(user) ? { avatar: user.avatar, color: user.color } : { avatar: 'peach', color: 0 };
}
