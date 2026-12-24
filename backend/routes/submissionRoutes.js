const express = require('express')
const admin = require('../middleware/authMiddleware')
const associate = require('../middleware/associateAuthMiddleware')
const ctrl = require('../controllers/submissionController')
const resources = require('../controllers/associateResourceController')

const router = express.Router()

// Resource media is uploaded directly to Cloudinary and verified before saving.
router.get('/resources/upload-signature', associate, ctrl.active, resources.signature)

for (const kind of ['resources', 'providers']) {
  const path = '/' + kind
  const actions = ctrl.forKind(kind)
  router.get(path + '/review', admin, actions.queue)
  router.patch(path + '/review/:id', admin, actions.review)
  const memberActions = kind === 'resources' ? resources : { list: actions.mine, save: actions.save, archive: actions.archive }
  router.get(path, associate, ctrl.active, memberActions.list)
  router.post(path, associate, ctrl.active, express.json(), memberActions.save)
  router.put(path + '/:id', associate, ctrl.active, express.json(), memberActions.save)
  router.delete(path + '/:id', associate, ctrl.active, memberActions.archive)
}
module.exports = router
