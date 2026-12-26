import { entry } from '@fixtures/e2e-lib-private-helper-param';

entry.readPrivateParam().toUpperCase();
entry.getRequiredResult().id.toUpperCase();
entry.readPassthrough().value.toUpperCase();
entry.composedApi().parser({ value: 'consumer' }).value.toUpperCase();
entry.getMemberResult().value.toUpperCase();
entry.getSelf().self;
entry.readConstrained().value.toUpperCase();

export const privateParam = entry.readPrivateParam();
export const requiredResult = entry.getRequiredResult();
export const passthrough = entry.readPassthrough();
export const parser = entry.composedApi().parser;
export const memberResult = entry.getMemberResult();
export const self = entry.getSelf();
export const constrained = entry.readConstrained();
