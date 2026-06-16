class HelperController {
  public async index() {
    return ['wrong target']
  }
}

export class UsersController {
  public async index() {
    return []
  }

  public propertyIndex = async () => {
    return []
  }

  public async show() {
    return null
  }
}

export function functionIndex() {
  return []
}
