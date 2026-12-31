<script setup>
import { ref } from 'vue';
import PackageCard from '../components/PackageCard.vue';

const isOpen = ref(false);
</script>

# {{ $params.pkg }}

<PackageCard v-model="isOpen" />

Import the button in your own page:

```md
<script setup>
import ExampleButton from '../components/ExampleButton.vue';
</script>
```
