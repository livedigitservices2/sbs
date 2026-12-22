const express = require('express')
const multer = require('multer')
const admin = require('../middleware/authMiddleware')
const associate = require('../middleware/associateAuthMiddleware')
const ctrl = require('../controllers/submissionController')

const router = express.Router()
const poster = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fields: 5, parts: 7, fileSize: 2 * 1024 * 1024, fieldSize: 8192 },
}).single('image')

for (const kind of ['resources', 'providers']) {
  const path = '/' + kind
  const actions = ctrl.forKind(kind)
  const parse = kind === 'resources' ? poster : express.json()
  router.get(path + '/review', admin, actions.queue)
  router.patch(path + '/review/:id', admin, actions.review)
  router.get(path, associate, ctrl.active, actions.mine)
  router.post(path, associate, ctrl.active, parse, actions.save)
  router.put(path + '/:id', associate, ctrl.active, parse, actions.save)
  router.delete(path + '/:id', associate, ctrl.active, actions.archive)
}
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError || req.is('multipart/form-data'))
    return res.status(400).json({ message: 'Invalid upload. Choose one image up to 2 MB.' })
  next(err)
})
module.exports = router
