interface _GlobalComponents {
  PromoModal: typeof import('../../components/PromoModal.vue')['default'];
  LazyPromoModal: typeof import('../components').LazyPromoModal;
}

declare module 'vue' {
  export interface GlobalComponents extends _GlobalComponents {}
}

export {};
