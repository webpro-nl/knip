---
theme: seriph
addons:
  - "@slidev/addon-katex"
---

# Fruits

<script setup>
import dayjs from 'dayjs';
import { ref } from 'vue';

const today = ref(dayjs());
</script>

<carbon-apple /> {{ today }}

<<< ./snippets/apple.ts#peel {1|2}

<<< @/snippets/prices.json

<!--
<<< @/snippets/removed.ts
-->

````md
<<< @/snippets/example.ts
---
src: ./pages/pear.md
---
````

---

# Agenda

---
src: ./sections/intro.md
---

---
src: ./pages/pear.md
hide: true
---
