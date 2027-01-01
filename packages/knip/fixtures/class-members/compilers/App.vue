<script setup lang="ts">
import { Store } from './store';

const store = new Store();
</script>

<template>{{ store.usedInTemplate }}</template>
