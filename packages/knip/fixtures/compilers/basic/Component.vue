<script setup lang="ts" generic="T extends Map<string, number>">
import { Enum } from './enum';
export interface Props {
  label: string;
}
defineProps<Props>();
Enum.Member;
</script>
