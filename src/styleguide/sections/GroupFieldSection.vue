<script setup lang="ts">
import { ref } from 'vue'
import { GroupField } from '@/components/ui/group-field'
import ExampleGroup from '../parts/ExampleGroup.vue'
import LabelColumn from '../parts/LabelColumn.vue'
import StateExample from '../parts/StateExample.vue'

// The card's groups (components/GroupField/preview.html): John's Strength & Mobility tracker.
const groups = [
  { name: 'Push Ups', size: 4 },
  { name: 'Hangs', size: 2 },
]
const archer = ref('')
const lizard = ref('Push Ups')
</script>

<!-- The card's states (components/GroupField/preview.html): live, so typing offers the groups. -->
<template>
  <ExampleGroup title="On the activity page">
    <StateExample state="Empty: type, or ↓ for the groups">
      <GroupField
        id="sg-group-field-empty"
        :value="archer"
        :groups="groups"
        @change="(name) => (archer = name)"
      />
    </StateExample>
    <StateExample state="In a group">
      <GroupField
        id="sg-group-field-set"
        :value="lizard"
        :groups="groups"
        @change="(name) => (lizard = name)"
      />
    </StateExample>
    <StateExample state="A new activity before its name">
      <GroupField id="sg-group-field-disabled" value="" :groups="groups" disabled />
    </StateExample>
    <StateExample state="Beside its label, on an activity’s page (K321)">
      <LabelColumn>
        <GroupField
          id="sg-group-field-beside"
          :value="lizard"
          :groups="groups"
          @change="(name) => (lizard = name)"
        />
      </LabelColumn>
    </StateExample>
    <StateExample state="In the activity modal’s head, its words right after “Group” (K330)">
      <GroupField
        id="sg-group-field-inline"
        :value="archer"
        :groups="groups"
        inline
        class="w-[max(280px,calc(var(--u)*280))]"
        @change="(name) => (archer = name)"
      />
    </StateExample>
  </ExampleGroup>
</template>
