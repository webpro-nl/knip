<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import UserCard from './UserCard.vue';
import UserTable from './UserTable.vue';

const first = <T>(items: T[]) => items[0];
const HelpDialog = defineAsyncComponent(() => import('./HelpDialog.vue'));
</script>

<template>
  <UserCard :user="first([{ name: 'Ada' }])" />
  <UserTable />
  <HelpDialog />
</template>
