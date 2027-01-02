<script lang="jsx">
import { defineAsyncComponent, defineComponent } from 'vue';

const Avatar = defineAsyncComponent(() => import('./Avatar.vue'));

export default defineComponent({
  props: ['user'],
  render() {
    return <Avatar name={this.user.name} />;
  },
});
</script>
