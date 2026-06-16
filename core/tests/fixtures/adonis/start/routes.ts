import router from '@adonisjs/core/services/router'
import UsersController from '#controllers/users_controller'
import FallbackController from '#controllers/fallback_controller'
import AdminController from '#controllers/admin'
const LazyUsersController = () => import('#controllers/users_controller')
const ImportedUsersController = import('#controllers/users_controller')

router.get('/users', [UsersController, 'index'])
router.post('/fallback', [FallbackController, 'index'])
router.delete('/admin', [AdminController, 'index'])
router.get('/lazy-users', [LazyUsersController, 'show'])
router.get('/imported-users', [ImportedUsersController, 'propertyIndex'])
router.get('/function-users', [UsersController, 'functionIndex'])
router.get('/missing-method', [UsersController, 'missing'])
router.get('/inline', () => [])
const tuple = [UsersController, 'index']
