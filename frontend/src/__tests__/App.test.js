import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import App from '../App.vue'

describe('App', () => {
  it('renders properly', () => {
    const wrapper = mount(App)
    expect(wrapper.find('nav').exists()).toBe(true)
    expect(wrapper.find('main').exists()).toBe(true)
  })

  it('has navigation links', () => {
    const wrapper = mount(App)
    const links = wrapper.findAll('a')
    expect(links.length).toBeGreaterThan(0)
  })
}) 