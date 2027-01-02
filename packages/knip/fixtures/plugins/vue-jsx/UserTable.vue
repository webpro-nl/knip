<script setup lang="tsx">
import { defineAsyncComponent } from 'vue';
import * as api from './api.ts';

const users = await api.getUsers();
const columns = [{ title: 'Name', render: (user: { name: string }) => <b>{user.name}</b> }];
const EditDialog = defineAsyncComponent(() => import('./EditDialog.vue'));
</script>

<template>
  <component v-for="user in users" :is="columns[0].render(user)" />
  <EditDialog />
</template>
