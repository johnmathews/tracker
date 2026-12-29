import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { FORMATS, FormatBar } from '@/components/ui/format-bar'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

function mountBar(props: InstanceType<typeof FormatBar>['$props'] = {}): VueWrapper {
  wrapper = mount(FormatBar, { props, attachTo: document.body })
  return wrapper
}
const button = (name: string) => wrapper!.get(`button[aria-label="${name}"]`)

describe('FormatBar (K255)', () => {
  it('is a toolbar named Format with the six formats, in order', () => {
    mountBar()
    const bar = wrapper!.get('[role="toolbar"]')
    expect(bar.attributes('aria-label')).toBe('Format')
    expect(wrapper!.findAll('button').map((b) => b.attributes('aria-label'))).toEqual([
      'Bold',
      'Italic',
      'Bulleted list',
      'Numbered list',
      'Link',
      'Code',
    ])
    expect(FORMATS.map((f) => f.key)).toEqual([
      'bold',
      'italic',
      'bullet',
      'ordered',
      'link',
      'code',
    ])
  })

  it('shows which formats the selection has', () => {
    mountBar({ active: { italic: true, link: true } })
    expect(button('Bold').attributes('aria-pressed')).toBe('false')
    expect(button('Italic').attributes('aria-pressed')).toBe('true')
    expect(button('Link').attributes('aria-pressed')).toBe('true')
  })

  it('says which format was pressed', async () => {
    mountBar()
    await button('Bold').trigger('click')
    await button('Numbered list').trigger('click')
    expect(wrapper!.emitted('format')).toEqual([['bold'], ['ordered']])
  })

  it('keeps focus where it was on a press: the notes keep the cursor and the keyboard', async () => {
    mountBar()
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    button('Bold').element.dispatchEvent(down)
    expect(down.defaultPrevented).toBe(true)
    const pointer = new Event('pointerdown', { bubbles: true, cancelable: true })
    button('Italic').element.dispatchEvent(pointer)
    expect(pointer.defaultPrevented).toBe(true)
  })

  it('turns into a link field on Link, and Enter adds the link', async () => {
    mountBar()
    await button('Link').trigger('click')
    const field = wrapper!.get<HTMLInputElement>('input[aria-label="Link"]')
    expect(field.attributes('placeholder')).toBe('Paste a link')
    expect(document.activeElement).toBe(field.element)
    await field.setValue('youtube.com/watch?v=1')
    await field.trigger('keydown', { key: 'Enter' })
    expect(wrapper!.emitted('link')).toEqual([['https://youtube.com/watch?v=1']])
    expect(wrapper!.find('input[aria-label="Link"]').exists()).toBe(false)
  })

  it('adds the link from Add, and refuses an address that isn’t the web', async () => {
    mountBar()
    await button('Link').trigger('click')
    const field = wrapper!.get<HTMLInputElement>('input[aria-label="Link"]')
    await field.setValue('javascript:alert(1)')
    await wrapper!.get('[data-testid="format-link-add"]').trigger('click')
    expect(wrapper!.emitted('link')).toBeUndefined()
    expect(wrapper!.find('input[aria-label="Link"]').exists()).toBe(true)
  })

  describe('an address it can’t use (K480)', () => {
    async function refuse(address: string): Promise<HTMLInputElement> {
      mountBar()
      await button('Link').trigger('click')
      const field = wrapper!.get<HTMLInputElement>('input[aria-label="Link"]')
      expect(field.attributes('aria-invalid')).toBeUndefined()
      await field.setValue(address)
      await wrapper!.get('[data-testid="format-link-add"]').trigger('click')
      return field.element
    }
    const message = () => wrapper!.find('[role="alert"]')

    it('says so under the field, tied to it, with the field keeping focus and its words', async () => {
      const field = await refuse('squat video')
      expect(message().text()).toBe('That isn’t a web address. Paste another.')
      expect(field.getAttribute('aria-invalid')).toBe('true')
      expect(field.getAttribute('aria-describedby')).toBe(message().attributes('id'))
      expect(document.activeElement).toBe(field)
      expect(field.value).toBe('squat video')
    })

    it('asks for one first when the field is empty', async () => {
      await refuse('  ')
      expect(message().text()).toBe('Paste a web address first.')
    })

    it('goes as the words change, and Enter adds the better one', async () => {
      const field = await refuse('squat video')
      const input = wrapper!.get('input[aria-label="Link"]')
      await input.setValue('youtube.com/squat')
      expect(message().exists()).toBe(false)
      expect(field.hasAttribute('aria-invalid')).toBe(false)
      expect(field.hasAttribute('aria-describedby')).toBe(false)
      await input.trigger('keydown', { key: 'Enter' })
      expect(wrapper!.emitted('link')).toEqual([['https://youtube.com/squat']])
    })

    it('is gone when Link is pressed again after Escape', async () => {
      await refuse('squat video')
      await wrapper!.get('input[aria-label="Link"]').trigger('keydown', { key: 'Escape' })
      await button('Link').trigger('click')
      expect(message().exists()).toBe(false)
    })
  })

  it('goes back to the buttons on Escape, adding nothing', async () => {
    mountBar()
    await button('Link').trigger('click')
    await wrapper!.get('input[aria-label="Link"]').trigger('keydown', { key: 'Escape' })
    expect(wrapper!.find('input[aria-label="Link"]').exists()).toBe(false)
    expect(wrapper!.emitted('link')).toBeUndefined()
    expect(wrapper!.emitted('linkDone')).toHaveLength(1)
  })

  it('takes a link off when Link is pressed on one', async () => {
    mountBar({ active: { link: true } })
    await button('Link').trigger('click')
    expect(wrapper!.find('input[aria-label="Link"]').exists()).toBe(false)
    expect(wrapper!.emitted('format')).toEqual([['link']])
  })

  it('draws docked full width above a keyboard, or floating as a panel', () => {
    mountBar({ docked: true })
    expect(wrapper!.get('[role="toolbar"]').attributes('data-docked')).toBe('true')
    wrapper!.unmount()
    mountBar()
    expect(wrapper!.get('[role="toolbar"]').attributes('data-docked')).toBeUndefined()
  })
})
