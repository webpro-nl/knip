<script setup lang="ts">
import confetti from 'canvas-confetti';
import { slides } from '#slidev/slides';
import { useNav } from '@slidev/client';
import CarbonApple from '~icons/carbon/apple';

const { currentPage } = useNav();
</script>

<template>
  <button @click="confetti()"><CarbonApple /> {{ currentPage }} / {{ slides.length }}</button>
</template>
