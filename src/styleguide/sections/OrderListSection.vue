<script setup lang="ts">
import ExampleGroup from '../parts/ExampleGroup.vue'
import OrderExample from '../parts/OrderExample.vue'
import StateExample from '../parts/StateExample.vue'
</script>

<!-- The app's own Order tab (components/OrderList/preview.html). The grips and the pickers work, and
     nothing is saved. -->
<template>
  <ExampleGroup>
    <StateExample state="An order" class="w-full">
      <OrderExample id="sg-order-list-order" state="order" />
    </StateExample>
    <StateExample state="Places that don’t match a goal, and a programme with none" class="w-full">
      <OrderExample id="sg-order-list-goals" state="goals" />
    </StateExample>
    <StateExample state="Offered, before there is an order" class="w-full">
      <OrderExample id="sg-order-list-offer" state="offer" />
    </StateExample>
    <StateExample state="No programme" class="w-full">
      <OrderExample id="sg-order-list-none" state="none" />
    </StateExample>
  </ExampleGroup>
</template>
